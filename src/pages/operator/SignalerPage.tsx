import { useState } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import {
  Info, CheckCircle, Loader, Package, Wrench,
  AlertTriangle, Camera, X, ShieldAlert,
} from 'lucide-react'

/* ─── Configuration par type ─── */
const KIND_OPTIONS = [
  {
    value:       'info',
    label:       'Information',
    sublabel:    'Renseignement, observation, message au chef',
    icon:        Info,
    color:       '#1e7aad',
    bg:          '#e8f4fc',
    photoLabel:  null,
    photoForce:  false,
    descLabel:   'Message',
    descHint:    'Ce que tu veux signaler…',
    descReq:     false,
  },
  {
    value:       'materiel',
    label:       'Besoin de matériel',
    sublabel:    'Article manquant, consommable à réapprovisionner',
    icon:        Package,
    color:       '#7c3aed',
    bg:          '#f5f3ff',
    photoLabel:  'Photo (optionnelle)',
    photoForce:  false,
    descLabel:   'Commentaire (optionnel)',
    descHint:    'Précisions…',
    descReq:     false,
  },
  {
    value:       'panne',
    label:       'Panne / problème',
    sublabel:    'Équipement qui ne fonctionne plus ou mal',
    icon:        Wrench,
    color:       '#d97706',
    bg:          '#fffbeb',
    photoLabel:  'Photo de la panne (fortement conseillée)',
    photoForce:  false,
    descLabel:   'Décris la panne *',
    descHint:    'Ex : la pompe fait un bruit anormal depuis 10h, odeur de brûlé…',
    descReq:     true,
  },
] as const

type KindValue = 'info' | 'materiel' | 'panne'

export default function SignalerPage() {
  const { user }     = useAuth()
  const { worksite } = useWorksite()

  const [kind,        setKind]        = useState<KindValue>('info')
  const [article,     setArticle]     = useState('')
  const [qty,         setQty]         = useState('')
  const [description, setDescription] = useState('')
  const [bloqueReponse, setBloqueReponse] = useState<'oui' | 'non' | null>(null)
  const [photoFile,   setPhotoFile]   = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [saving,      setSaving]      = useState(false)
  const [ok,          setOk]          = useState(false)
  const [erreur,      setErreur]      = useState('')

  const cfg = KIND_OPTIONS.find(o => o.value === kind)!

  function reset() {
    setArticle(''); setQty(''); setDescription('')
    setBloqueReponse(null)
    setPhotoFile(null); setPhotoPreview(null)
    setErreur('')
  }

  function handleKind(k: KindValue) {
    setKind(k)
    setBloqueReponse(null)
    setPhotoFile(null); setPhotoPreview(null)
    setDescription('')
  }

  function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  const peutEnvoyer =
    !!worksite &&
    !(cfg.descReq && !description.trim()) &&
    !(kind === 'materiel' && !article.trim()) &&
    bloqueReponse !== 'oui'   // si bloque=oui, on redirige vers Urgence

  async function envoyer() {
    if (!user || !worksite || !peutEnvoyer) return
    setSaving(true); setErreur('')

    let photo_url: string | null = null

    if (photoFile) {
      try {
        const ext  = photoFile.name.split('.').pop() ?? 'jpg'
        const path = `requests/${worksite.id}/${Date.now()}.${ext}`
        const { data: up } = await supabase.storage.from('photos').upload(path, photoFile, { upsert: true })
        if (up?.path) {
          const { data: pub } = supabase.storage.from('photos').getPublicUrl(up.path)
          photo_url = pub.publicUrl
        }
      } catch {
        // photo ignorée si upload échoue, on envoie quand même
      }
    }

    const { error } = await supabase.from('requests').insert({
      user_id:     user.id,
      worksite_id: worksite.id,
      level:       1,
      kind,
      article:     article.trim() || null,
      qty:         qty ? parseFloat(qty) : null,
      description: description.trim() || null,
      photo_url,
      at:          new Date().toISOString(),
    })

    setSaving(false)
    if (error) { setErreur("Envoi échoué. Vérifie ta connexion et réessaie — ton message n'a pas été envoyé."); return }
    setOk(true)
    setTimeout(() => { setOk(false); reset() }, 4000)
  }

  /* ── Confirmation envoi ── */
  if (ok) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem', textAlign: 'center' }}>
      <CheckCircle size={56} color="#16a34a" />
      <p style={{ fontWeight: 700, fontSize: '1.1rem', margin: 0 }}>Signalement envoyé !</p>
      <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: 0 }}>Le chef en sera informé rapidement.</p>
    </div>
  )

  /* ── Aucun chantier ── */
  if (!worksite) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', gap: '0.75rem', textAlign: 'center', padding: '2rem' }}>
      <p style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>Aucun chantier actif</p>
      <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: 0 }}>
        Tu n'es pas encore affecté à un chantier. Demande à ton chef.
      </p>
    </div>
  )

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Contacter le chef</h1>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.88rem', color: 'var(--color-texte-doux)', lineHeight: 1.5 }}>
        Pour lui signaler quelque chose ou lui faire une demande. Pour une urgence, utilise le bouton rouge <strong>Urgence</strong> en haut à droite.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        {/* ── Choix du type ── */}
        <div>
          <label style={{ display: 'block', fontWeight: 700, marginBottom: '0.5rem', fontSize: '0.88rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-texte-doux)' }}>
            Type de signalement
          </label>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {KIND_OPTIONS.map(o => {
              const Icon = o.icon
              const selected = kind === o.value
              return (
                <button key={o.value} onClick={() => handleKind(o.value)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.75rem',
                    padding: '0.75rem 1rem', borderRadius: '0.75rem', border: '1.5px solid',
                    borderColor: selected ? o.color : 'var(--color-bordure)',
                    background:  selected ? o.bg    : 'var(--color-fond)',
                    cursor: 'pointer', textAlign: 'left', width: '100%',
                    transition: 'border-color 0.15s, background 0.15s',
                  }}>
                  <Icon size={20} color={selected ? o.color : 'var(--color-texte-doux)'} style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: selected ? 700 : 500, fontSize: '0.95rem', color: selected ? o.color : 'var(--color-texte)' }}>
                      {o.label}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-texte-doux)', marginTop: '0.1rem' }}>
                      {o.sublabel}
                    </p>
                  </div>
                  {selected && (
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: o.color, flexShrink: 0 }} />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* ── Question : ça bloque le travail ? (panne uniquement) ── */}
        {kind === 'panne' && (
          <div style={{ background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: '0.75rem', padding: '0.9rem 1rem' }}>
            <p style={{ margin: '0 0 0.65rem', fontWeight: 700, fontSize: '0.9rem', color: '#92400e' }}>
              Est-ce que ça bloque complètement le travail en ce moment ?
            </p>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={() => setBloqueReponse('oui')}
                style={{
                  flex: 1, padding: '0.6rem', borderRadius: '0.6rem', border: '1.5px solid',
                  borderColor: bloqueReponse === 'oui' ? '#dc2626' : 'var(--color-bordure)',
                  background:  bloqueReponse === 'oui' ? '#fee2e2' : 'var(--color-fond)',
                  fontWeight: bloqueReponse === 'oui' ? 700 : 500,
                  color:       bloqueReponse === 'oui' ? '#dc2626' : 'var(--color-texte)',
                  cursor: 'pointer', fontSize: '0.9rem',
                }}>
                Oui, arrêt total
              </button>
              <button onClick={() => setBloqueReponse('non')}
                style={{
                  flex: 1, padding: '0.6rem', borderRadius: '0.6rem', border: '1.5px solid',
                  borderColor: bloqueReponse === 'non' ? '#16a34a' : 'var(--color-bordure)',
                  background:  bloqueReponse === 'non' ? '#f0fdf4' : 'var(--color-fond)',
                  fontWeight: bloqueReponse === 'non' ? 700 : 500,
                  color:       bloqueReponse === 'non' ? '#16a34a' : 'var(--color-texte)',
                  cursor: 'pointer', fontSize: '0.9rem',
                }}>
                Non, on peut continuer
              </button>
            </div>

            {/* Si ça bloque → redirection vers Urgence */}
            {bloqueReponse === 'oui' && (
              <div style={{ marginTop: '0.85rem', background: '#fee2e2', border: '2px solid #dc2626', borderRadius: '0.65rem', padding: '0.85rem 1rem', display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                <ShieldAlert size={22} color="#dc2626" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                <div>
                  <p style={{ margin: '0 0 0.3rem', fontWeight: 800, fontSize: '0.95rem', color: '#7f1d1d' }}>
                    Utilise le bouton Urgence
                  </p>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#991b1b', lineHeight: 1.4 }}>
                    En haut à droite → <strong>Urgence</strong> → "Bloquer le chantier".<br />
                    Un signalement niveau 1 ne stoppe pas les opérations.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Champs spécifiques matériel ── */}
        {kind === 'materiel' && (
          <>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                Quel article ? *
              </label>
              <input className="input" value={article} onChange={e => setArticle(e.target.value)}
                placeholder="Ex : Buses de sablage, gants nitrile, disques…" />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Quantité</label>
              <input className="input" type="number" min="1" value={qty} onChange={e => setQty(e.target.value)}
                placeholder="Ex : 4" style={{ maxWidth: '120px' }} />
            </div>
          </>
        )}

        {/* ── Description ── (masquée si bloqueReponse === 'oui') */}
        {bloqueReponse !== 'oui' && (
          <>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                {cfg.descLabel}
              </label>
              <textarea value={description} onChange={e => setDescription(e.target.value)}
                placeholder={cfg.descHint}
                rows={kind === 'panne' ? 3 : 2}
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '0.65rem',
                  borderRadius: '0.5rem',
                  border: `1.5px solid ${cfg.descReq && !description.trim() ? '#fb923c' : 'var(--color-bordure)'}`,
                  fontSize: '0.9rem', resize: 'vertical', fontFamily: 'inherit',
                }}
              />
            </div>

            {/* ── Photo ── */}
            {cfg.photoLabel !== null && (
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem', fontSize: '0.9rem' }}>
                  {cfg.photoLabel}
                </label>

                {photoPreview ? (
                  <div style={{ position: 'relative', display: 'inline-block', width: '100%' }}>
                    <img src={photoPreview} alt="Aperçu" style={{ width: '100%', maxHeight: '200px', objectFit: 'cover', borderRadius: '0.65rem', display: 'block' }} />
                    <button onClick={() => { setPhotoFile(null); setPhotoPreview(null) }}
                      style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '999px', padding: '0.3rem', cursor: 'pointer', color: '#fff', display: 'flex', lineHeight: 0 }}>
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <label style={{ display: 'block', cursor: 'pointer' }}>
                    <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} style={{ display: 'none' }} />
                    <div style={{
                      border: `2px dashed ${kind === 'panne' ? '#fbbf24' : 'var(--color-bordure)'}`,
                      borderRadius: '0.75rem', padding: '1.5rem 1rem', textAlign: 'center',
                      background: kind === 'panne' ? '#fffbeb' : 'var(--color-fond)',
                    }}>
                      <Camera size={32} color={kind === 'panne' ? '#d97706' : 'var(--color-texte-doux)'} style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                      <p style={{ margin: 0, fontWeight: 600, color: kind === 'panne' ? '#d97706' : 'var(--color-texte-doux)', fontSize: '0.88rem' }}>
                        {kind === 'panne' ? 'Prendre une photo de la panne' : 'Prendre une photo'}
                      </p>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
                        Ou choisir depuis la galerie
                      </p>
                    </div>
                  </label>
                )}

                {kind === 'panne' && !photoFile && (
                  <p style={{ margin: '0.4rem 0 0', fontSize: '0.78rem', color: '#d97706', fontWeight: 600 }}>
                    ⚠ Une photo aide le chef à comprendre la panne sans se déplacer.
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {erreur && <p style={{ margin: 0, color: 'var(--color-alerte-rouge)', fontSize: '0.85rem' }}>{erreur}</p>}

        {/* ── Bouton envoi ── */}
        {bloqueReponse !== 'oui' && (
          <button className="btn btn-primary btn-lg btn-full" onClick={envoyer}
            disabled={saving || !peutEnvoyer}
            style={{ minHeight: '52px' }}>
            {saving
              ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
              : <><AlertTriangle size={18} /> Envoyer au chef</>}
          </button>
        )}
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
