import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Photo, OperationType } from '@/types'
import { PHOTOS_OBLIGATOIRES } from '@/types'
import { Camera, CheckCircle, Loader, Upload } from 'lucide-react'

interface Props {
  operationId:       string
  worksiteId:        string
  operationType:     OperationType
  onPhotosComplete?: (ok: boolean) => void
}

export default function PhotosSection({ operationId, worksiteId, operationType, onPhotosComplete }: Props) {
  const { user }   = useAuth()
  const requises   = PHOTOS_OBLIGATOIRES[operationType] ?? []
  const [photos,    setPhotos]    = useState<Photo[]>([])
  const [uploading, setUploading] = useState<string | null>(null)
  const [erreurs,   setErreurs]   = useState<Record<string, string>>({})
  const inputRef    = useRef<HTMLInputElement>(null)
  const pendingType = useRef<string | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase.from('photos').select('id,type,url').eq('operation_id', operationId).limit(200)
    setPhotos((data ?? []) as Photo[])
  }, [operationId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const toutesPresentes = requises.every(r => photos.some(p => p.type === r.type))
    onPhotosComplete?.(requises.length === 0 || toutesPresentes)
  }, [photos, requises])

  function demarrerUpload(type: string) {
    pendingType.current = type
    inputRef.current?.click()
  }

  async function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    const type = pendingType.current
    if (!file || !type || !user) return

    setUploading(type)
    setErreurs(err => ({ ...err, [type]: '' }))

    const ext  = file.name.split('.').pop() ?? 'jpg'
    const path = `${worksiteId}/${operationId}/${type}_${Date.now()}.${ext}`

    const { data: sd, error: se } = await supabase.storage
      .from('photos')
      .upload(path, file, { contentType: file.type, upsert: false })

    if (se) {
      const msg = se.message?.includes('Bucket not found')
        ? 'Bucket "photos" introuvable — crée-le dans Supabase Dashboard → Storage → New bucket → Nom : photos → Public : oui.'
        : `Upload impossible : ${se.message}`
      setErreurs(err => ({ ...err, [type]: msg }))
      setUploading(null)
      e.target.value = ''
      return
    }

    const { data: { publicUrl } } = supabase.storage.from('photos').getPublicUrl(sd.path)

    await supabase.from('photos').insert({
      operation_id: operationId,
      worksite_id:  worksiteId,
      type,
      url:          publicUrl,
      taken_by:     user.id,
    })

    setUploading(null)
    e.target.value = ''
    await load()
  }

  if (requises.length === 0) return null

  const toutesPresentes = requises.every(r => photos.some(p => p.type === r.type))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      {toutesPresentes && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#dcfce7', borderRadius: '0.65rem', padding: '0.55rem 0.75rem' }}>
          <CheckCircle size={15} color="#16a34a" />
          <span style={{ fontSize: '0.8rem', color: '#14532d', fontWeight: 600 }}>
            Toutes les photos obligatoires sont présentes
          </span>
        </div>
      )}

      {/* input caché — activé programmatiquement pour cibler la caméra */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={onFileChange}
      />

      {requises.map(r => {
        const photo     = photos.find(p => p.type === r.type)
        const isLoading = uploading === r.type
        const err       = erreurs[r.type]

        return (
          <div
            key={r.type}
            style={{
              padding: '0.85rem', borderRadius: '0.75rem',
              background: photo ? '#f0fdf4' : 'var(--color-fond)',
              border: `1.5px solid ${photo ? '#86efac' : '#fca5a5'}`,
              display: 'flex', flexDirection: 'column', gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{ color: photo ? '#16a34a' : '#dc2626', flexShrink: 0 }}>
                {photo ? <CheckCircle size={20} /> : <Camera size={20} />}
              </div>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{r.label}</span>
                {!photo && (
                  <span style={{ display: 'block', fontSize: '0.7rem', color: '#dc2626', fontWeight: 700 }}>
                    Obligatoire
                  </span>
                )}
              </div>
              {!photo && (
                <button
                  className="btn btn-primary"
                  style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem', gap: '0.35rem', minHeight: '2.25rem', flexShrink: 0 }}
                  onClick={() => demarrerUpload(r.type)}
                  disabled={!!isLoading}
                >
                  {isLoading
                    ? <Loader size={15} style={{ animation: 'spin 1s linear infinite' }} />
                    : <><Upload size={15} /> Prendre</>}
                </button>
              )}
            </div>

            {photo && (
              <img
                src={photo.url}
                alt={r.label}
                style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', borderRadius: '0.5rem' }}
              />
            )}

            {err && (
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#dc2626', lineHeight: 1.4 }}>{err}</p>
            )}
          </div>
        )
      })}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
