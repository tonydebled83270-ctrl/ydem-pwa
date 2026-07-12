import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Reserve } from '@/types'
import { AlertCircle, CheckCircle, Loader, Filter, Camera, X } from 'lucide-react'

type Filtre = 'toutes' | 'ouverte' | 'traitee'

const SEV_CONFIG: Record<string, { label: string; bg: string; color: string; border: string }> = {
  faible:   { label: 'Faible',   bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  moyenne:  { label: 'Moyenne',  bg: '#fef9c3', color: '#92400e', border: '#fde047' },
  critique: { label: 'Critique', bg: '#fee2e2', color: '#dc2626', border: '#fca5a5' },
}

interface ReserveEnrichie extends Reserve {
  worksite_name?:   string
  worksite_status?: string
  creator_name?:    string
}

/* État local du formulaire de résolution par réserve */
interface ResolutionState {
  note:         string
  photoFile:    File | null
  photoPreview: string | null
  saving:       boolean
  erreur:       string
}

function emptyResolution(): ResolutionState {
  return { note: '', photoFile: null, photoPreview: null, saving: false, erreur: '' }
}

export default function ReservesPage() {
  const { user } = useAuth()
  const [reserves,   setReserves]   = useState<ReserveEnrichie[]>([])
  const [loading,    setLoading]    = useState(true)
  const [filtre,     setFiltre]     = useState<Filtre>('ouverte')
  /* id de la réserve dont le panel de résolution est ouvert */
  const [resolving,  setResolving]  = useState<string | null>(null)
  /* état du formulaire de résolution */
  const [resoState,  setResoState]  = useState<ResolutionState>(emptyResolution())

  async function load() {
    setLoading(true)
    const { data: res } = await supabase
      .from('reserves')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300)

    if (!res) { setLoading(false); return }

    const wsIds   = [...new Set(res.map(r => r.worksite_id))]
    const userIds = [...new Set(res.map(r => r.created_by).filter(Boolean))] as string[]

    const [{ data: ws }, { data: users }] = await Promise.all([
      supabase.from('worksites').select('id, name, status').in('id', wsIds),
      supabase.from('users').select('id, name').in('id', userIds),
    ])

    const wsMap   = Object.fromEntries((ws   ?? []).map(w => [w.id, { name: w.name, status: w.status }]))
    const userMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))

    setReserves(res.map(r => ({
      ...r,
      worksite_name:   wsMap[r.worksite_id]?.name,
      worksite_status: wsMap[r.worksite_id]?.status,
      creator_name:    r.created_by ? userMap[r.created_by] : undefined,
    })) as ReserveEnrichie[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function ouvrirResolution(id: string) {
    setResolving(id)
    setResoState(emptyResolution())
  }

  function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setResoState(s => ({ ...s, photoFile: file, photoPreview: URL.createObjectURL(file) }))
  }

  async function confirmerTraitee(reserve: ReserveEnrichie) {
    if (!user) return
    const isCritique = reserve.severity === 'critique'

    /* Photo obligatoire pour les réserves critiques */
    if (isCritique && !resoState.photoFile) {
      setResoState(s => ({ ...s, erreur: 'Une photo de preuve est obligatoire pour les réserves critiques.' }))
      return
    }

    setResoState(s => ({ ...s, saving: true, erreur: '' }))

    let resolution_photo_url: string | null = null

    if (resoState.photoFile) {
      try {
        const ext  = resoState.photoFile.name.split('.').pop() ?? 'jpg'
        const path = `reserves/${reserve.worksite_id}/${reserve.id}_reso_${Date.now()}.${ext}`
        const { data: up } = await supabase.storage.from('photos').upload(path, resoState.photoFile, { upsert: true })
        if (up?.path) {
          const { data: pub } = supabase.storage.from('photos').getPublicUrl(up.path)
          resolution_photo_url = pub.publicUrl
        }
      } catch {
        // photo ignorée si upload échoue
      }
    }

    const now = new Date().toISOString()
    await supabase.from('reserves').update({
      status:               'traitee',
      resolved_at:          now,
      resolved_by:          user.id,
      resolution_note:      resoState.note.trim() || null,
      resolution_photo_url,
    }).eq('id', reserve.id)

    void supabase.from('journal').insert({
      type: 'reserve_treated', author: user.id, role: user.role, at: now,
      action: `Réserve traitée — ${reserve.title}`,
      detail: {
        chantier:   reserve.worksite_name,
        worksite_id: reserve.worksite_id,
        reserve:    reserve.title,
        severite:   reserve.severity,
        avec_photo: !!resolution_photo_url,
      },
    })

    setResolving(null)
    setResoState(emptyResolution())
    await load()
  }

  const filtrees = reserves.filter(r => {
    if (filtre === 'ouverte') {
      if (r.worksite_status === 'termine') return false
      return r.status === 'ouverte'
    }
    return filtre === 'toutes' || r.status === filtre
  })
  const nbOuvertes = reserves.filter(r => r.status === 'ouverte').length
  const nbTraitees = reserves.filter(r => r.status === 'traitee').length

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Réserves qualité</h1>

      {/* Compteurs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1rem' }}>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem' }}>
          <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#dc2626' }}>{nbOuvertes}</p>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>Ouvertes</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem' }}>
          <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#16a34a' }}>{nbTraitees}</p>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>Traitées</p>
        </div>
      </div>

      {/* Filtre */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', alignItems: 'center' }}>
        <Filter size={16} color="var(--color-texte-doux)" />
        {(['ouverte', 'traitee', 'toutes'] as Filtre[]).map(f => (
          <button key={f} onClick={() => setFiltre(f)}
            style={{
              padding: '0.35rem 0.85rem', borderRadius: '999px', border: '1.5px solid',
              borderColor: filtre === f ? 'var(--color-ydem)' : 'var(--color-bordure)',
              background:  filtre === f ? 'var(--color-ydem-light)' : 'var(--color-fond)',
              color:       filtre === f ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              fontSize: '0.82rem', fontWeight: filtre === f ? 700 : 400,
              cursor: 'pointer', textTransform: 'capitalize',
            }}>
            {f}
          </button>
        ))}
      </div>

      {/* Liste */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '2rem', color: 'var(--color-texte-doux)' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      ) : filtrees.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <AlertCircle size={36} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
          <p style={{ margin: 0, fontWeight: 500 }}>
            {filtre === 'ouverte' ? 'Aucune réserve ouverte' : filtre === 'traitee' ? 'Aucune réserve traitée' : 'Aucune réserve'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {filtrees.map(r => {
            const sev         = r.severity ? SEV_CONFIG[r.severity] : null
            const isCritique  = r.severity === 'critique'
            const isResolving = resolving === r.id

            return (
              <div key={r.id} className="card"
                style={{ opacity: r.status === 'traitee' ? 0.85 : 1, border: isResolving ? '2px solid var(--color-ydem)' : undefined }}>

                {/* En-tête réserve */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', marginBottom: '0.4rem' }}>
                  <div style={{ flexShrink: 0, marginTop: '0.1rem', color: r.status === 'traitee' ? '#16a34a' : '#dc2626' }}>
                    {r.status === 'traitee' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{r.title}</p>
                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                      {r.worksite_name ?? '—'}
                      {r.creator_name ? ` · ${r.creator_name}` : ''}
                      {r.worksite_status === 'termine' && (
                        <span style={{ marginLeft: '0.4rem', background: '#f1f5f9', color: '#64748b', borderRadius: '999px', padding: '0.05rem 0.5rem', fontSize: '0.7rem', fontWeight: 600 }}>
                          Chantier terminé
                        </span>
                      )}
                    </p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                      {new Date(r.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  {sev && (
                    <span style={{ background: sev.bg, color: sev.color, border: `1px solid ${sev.border}`, borderRadius: '999px', padding: '0.15rem 0.65rem', fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {sev.label}
                    </span>
                  )}
                </div>

                {/* Photo de création */}
                {r.photo_url && (
                  <a href={r.photo_url} target="_blank" rel="noopener noreferrer">
                    <img src={r.photo_url} alt="Photo réserve"
                      style={{ width: '100%', maxHeight: '140px', objectFit: 'cover', borderRadius: '0.5rem', marginBottom: '0.5rem', display: 'block' }} />
                  </a>
                )}

                {/* Résolution déjà faite */}
                {r.status === 'traitee' && (
                  <div style={{ marginTop: '0.35rem', paddingTop: '0.6rem', borderTop: '1px solid var(--color-bordure)' }}>
                    <p style={{ margin: '0 0 0.35rem', fontSize: '0.78rem', color: '#16a34a', fontWeight: 700 }}>
                      ✓ Traitée le {r.resolved_at ? new Date(r.resolved_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '—'}
                    </p>
                    {r.resolution_note && (
                      <p style={{ margin: '0 0 0.4rem', fontSize: '0.82rem', color: 'var(--color-texte)', fontStyle: 'italic', lineHeight: 1.4 }}>
                        « {r.resolution_note} »
                      </p>
                    )}
                    {r.resolution_photo_url && (
                      <a href={r.resolution_photo_url} target="_blank" rel="noopener noreferrer">
                        <img src={r.resolution_photo_url} alt="Preuve de résolution"
                          style={{ width: '100%', maxHeight: '130px', objectFit: 'cover', borderRadius: '0.5rem', display: 'block', border: '2px solid #bbf7d0' }} />
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.7rem', color: '#16a34a', fontWeight: 600 }}>Photo de preuve</p>
                      </a>
                    )}
                  </div>
                )}

                {/* Bouton ouvrir résolution */}
                {r.status === 'ouverte' && !isResolving && (
                  <button className="btn btn-lg btn-full"
                    style={{ background: 'var(--color-ydem)', color: '#fff', marginTop: '0.5rem' }}
                    onClick={() => ouvrirResolution(r.id)}>
                    <CheckCircle size={17} /> Traiter cette réserve
                  </button>
                )}

                {/* Panel de résolution inline */}
                {r.status === 'ouverte' && isResolving && (
                  <div style={{ marginTop: '0.75rem', borderTop: '1.5px solid var(--color-ydem)', paddingTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-ydem-dark)' }}>
                        Documenter la résolution
                      </p>
                      <button onClick={() => setResolving(null)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-texte-doux)', padding: '0.2rem' }}>
                        <X size={18} />
                      </button>
                    </div>

                    {/* Note de résolution */}
                    <div>
                      <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>
                        Ce qui a été fait <span style={{ fontWeight: 400, color: 'var(--color-texte-doux)' }}>(optionnel)</span>
                      </label>
                      <textarea
                        value={resoState.note}
                        onChange={e => setResoState(s => ({ ...s, note: e.target.value }))}
                        placeholder="Ex : Zone resablée et repeinte. Mesure DFT : 280 µm conforme."
                        rows={2}
                        style={{ width: '100%', boxSizing: 'border-box', padding: '0.6rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.88rem', fontFamily: 'inherit', resize: 'none' }}
                      />
                    </div>

                    {/* Photo de preuve */}
                    <div>
                      <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>
                        Photo de preuve
                        {isCritique
                          ? <span style={{ color: '#dc2626', marginLeft: '0.3rem' }}>*obligatoire</span>
                          : <span style={{ fontWeight: 400, color: 'var(--color-texte-doux)' }}> (fortement conseillée)</span>}
                      </label>

                      {resoState.photoPreview ? (
                        <div style={{ position: 'relative' }}>
                          <img src={resoState.photoPreview} alt="Aperçu"
                            style={{ width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '0.55rem', display: 'block' }} />
                          <button onClick={() => setResoState(s => ({ ...s, photoFile: null, photoPreview: null }))}
                            style={{ position: 'absolute', top: '0.4rem', right: '0.4rem', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '999px', padding: '0.3rem', cursor: 'pointer', color: '#fff', display: 'flex', lineHeight: 0 }}>
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <label style={{ display: 'block', cursor: 'pointer' }}>
                          <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} style={{ display: 'none' }} />
                          <div style={{
                            border: `2px dashed ${isCritique ? '#fca5a5' : 'var(--color-bordure)'}`,
                            borderRadius: '0.65rem', padding: '1.25rem 1rem', textAlign: 'center',
                            background: isCritique ? '#fff5f5' : 'var(--color-fond)',
                          }}>
                            <Camera size={28} color={isCritique ? '#dc2626' : 'var(--color-ydem)'} style={{ margin: '0 auto 0.4rem', display: 'block' }} />
                            <p style={{ margin: 0, fontWeight: 600, fontSize: '0.85rem', color: isCritique ? '#dc2626' : 'var(--color-ydem-dark)' }}>
                              {isCritique ? 'Prendre la photo de preuve (obligatoire)' : 'Prendre une photo'}
                            </p>
                          </div>
                        </label>
                      )}
                    </div>

                    {resoState.erreur && (
                      <p style={{ margin: 0, color: '#dc2626', fontSize: '0.82rem', fontWeight: 600 }}>{resoState.erreur}</p>
                    )}

                    <button className="btn btn-lg btn-full"
                      style={{ background: '#16a34a', color: '#fff', minHeight: '52px' }}
                      onClick={() => confirmerTraitee(r)}
                      disabled={resoState.saving}>
                      {resoState.saving
                        ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                        : <><CheckCircle size={18} /> Confirmer — Réserve traitée</>}
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
