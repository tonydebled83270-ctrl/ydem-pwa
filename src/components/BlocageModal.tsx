import { useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useWorksite } from '@/hooks/useWorksite'
import { supabase } from '@/lib/supabase'
import { AlertTriangle, X, CheckCircle, Loader, Camera, Phone, ShieldAlert, PauseOctagon } from 'lucide-react'
import { type BlocageType } from '@/types'

const BLOCAGE_OPTIONS: { value: BlocageType; label: string }[] = [
  { value: 'acces_refuse',  label: 'Accès refusé (armateur / site)' },
  { value: 'chaudronnerie', label: 'Chaudronnerie / soudure non terminée' },
  { value: 'hygrometrie',   label: 'Hygrométrie hors plage' },
  { value: 'ventilation',   label: 'Ventilation insuffisante' },
  { value: 'echafaudage',   label: 'Échafaudage non conforme' },
  { value: 'materiel',      label: 'Matériel manquant' },
  { value: 'autre',         label: 'Autre (précise ci-dessous)' },
]

interface Props {
  onClose: () => void
}

type Niveau = 'danger' | 'blocage'
type Etape  = 'choix' | 'type' | 'photo' | 'ok'

export default function BlocageModal({ onClose }: Props) {
  const { user }     = useAuth()
  const { worksite } = useWorksite()

  const [etape,        setEtape]        = useState<Etape>('choix')
  const [niveau,       setNiveau]       = useState<Niveau | null>(null)
  const [blocageType,  setBlocageType]  = useState<BlocageType>('acces_refuse')
  const [description,  setDescription]  = useState('')
  const [photoFile,    setPhotoFile]    = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [sending,      setSending]      = useState(false)
  const [erreur,       setErreur]       = useState('')

  const peutContinuer = !(blocageType === 'autre' && !description.trim())

  /* Couleurs selon le niveau choisi */
  const couleur = niveau === 'danger' ? '#dc2626' : '#ea580c'
  const fondCouleur = niveau === 'danger' ? '#fef2f2' : '#fff7ed'
  const titreBandeau = niveau === 'danger' ? 'DANGER SÉCURITÉ' : 'BLOCAGE CHANTIER'

  function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPhotoFile(file)
    setPhotoPreview(URL.createObjectURL(file))
  }

  function choisir(n: Niveau) {
    setNiveau(n)
    setEtape(n === 'danger' ? 'photo' : 'type')
  }

  async function envoyer() {
    if (!user || !worksite) return
    setSending(true); setErreur('')

    let photo_url: string | null = null

    if (photoFile) {
      try {
        const ext  = photoFile.name.split('.').pop() ?? 'jpg'
        const path = `blocages/${worksite.id}/${Date.now()}.${ext}`
        const { data: up } = await supabase.storage.from('photos').upload(path, photoFile, { upsert: true })
        if (up?.path) {
          const { data: pub } = supabase.storage.from('photos').getPublicUrl(up.path)
          photo_url = pub.publicUrl
        }
      } catch {
        // photo ignorée si l'upload échoue
      }
    }

    if (niveau === 'danger') {
      /* Urgence sécurité → demande niveau 3 */
      const { error } = await supabase.from('requests').insert({
        user_id:     user.id,
        worksite_id: worksite.id,
        level:       3,
        kind:        'securite',
        description: description.trim() || 'Danger sécurité signalé',
        at:          new Date().toISOString(),
        handled:     false,
      })
      setSending(false)
      if (error) { setErreur("Impossible d'envoyer. Réessaie."); return }
      void supabase.from('journal').insert({
        type: 'urgence', author: user.id, role: user.role, at: new Date().toISOString(),
        action: 'DANGER SÉCURITÉ signalé',
        detail: { chantier: worksite.name, worksite_id: worksite.id, type: 'securite' },
        reason: description.trim() || null,
      })
    } else {
      /* Blocage chantier → table blocages */
      const { error } = await supabase.from('blocages').insert({
        worksite_id: worksite.id,
        type:        blocageType,
        description: description.trim() || null,
        reported_by: user.id,
        photo_url,
      })
      setSending(false)
      if (error) { setErreur("Impossible d'envoyer. Réessaie."); return }
      void supabase.from('journal').insert({
        type: 'urgence', author: user.id, role: user.role, at: new Date().toISOString(),
        action: `Blocage — ${BLOCAGE_OPTIONS.find(o => o.value === blocageType)?.label ?? blocageType}`,
        detail: { chantier: worksite.name, worksite_id: worksite.id, type: blocageType },
        reason: description.trim() || null,
      })
    }

    setEtape('ok')
  }

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 500,
      background: 'rgba(0,0,0,0.82)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '1rem',
    }}>
      <div style={{
        background: '#fff', width: '100%', maxWidth: '430px',
        borderRadius: '1rem', overflow: 'hidden',
        border: `3px solid ${niveau ? couleur : '#dc2626'}`,
        maxHeight: '92svh', display: 'flex', flexDirection: 'column',
      }}>

        {/* En-tête */}
        <div style={{ background: niveau ? couleur : '#dc2626', padding: '0.9rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={22} color="#fff" />
            <span style={{ color: '#fff', fontWeight: 800, fontSize: '1.05rem' }}>{niveau ? titreBandeau : 'URGENCE'}</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#fff', padding: '0.25rem', lineHeight: 0 }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', overflowY: 'auto', flex: 1 }}>

          {/* ── Étape 0 : Choix du niveau ── */}
          {etape === 'choix' && (
            <>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', textAlign: 'center' }}>
                Quelle est la situation ?
              </p>

              {/* Option 1 : Danger sécurité */}
              <button onClick={() => choisir('danger')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '1rem',
                  padding: '1.1rem 1.25rem', borderRadius: '0.85rem',
                  background: '#fef2f2', border: '2.5px solid #dc2626',
                  cursor: 'pointer', textAlign: 'left', width: '100%', minHeight: '80px',
                }}>
                <ShieldAlert size={36} color="#dc2626" style={{ flexShrink: 0 }} />
                <div>
                  <p style={{ margin: '0 0 0.2rem', fontWeight: 800, fontSize: '1rem', color: '#7f1d1d' }}>
                    Danger sécurité
                  </p>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#991b1b' }}>
                    Risque pour une personne — arrêt immédiat
                  </p>
                </div>
              </button>

              {/* Option 2 : Bloquer le chantier */}
              <button onClick={() => choisir('blocage')}
                style={{
                  display: 'flex', alignItems: 'center', gap: '1rem',
                  padding: '1.1rem 1.25rem', borderRadius: '0.85rem',
                  background: '#fff7ed', border: '2.5px solid #ea580c',
                  cursor: 'pointer', textAlign: 'left', width: '100%', minHeight: '80px',
                }}>
                <PauseOctagon size={36} color="#ea580c" style={{ flexShrink: 0 }} />
                <div>
                  <p style={{ margin: '0 0 0.2rem', fontWeight: 800, fontSize: '1rem', color: '#7c2d12' }}>
                    Bloquer le chantier
                  </p>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#9a3412' }}>
                    Travaux impossibles — problème technique ou accès
                  </p>
                </div>
              </button>
            </>
          )}

          {/* ── Confirmé ── */}
          {etape === 'ok' && (
            <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
              <CheckCircle size={52} color="#16a34a" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
              <p style={{ fontWeight: 800, fontSize: '1.1rem', margin: '0 0 0.4rem' }}>
                {niveau === 'danger' ? 'Alerte envoyée !' : 'Blocage signalé !'}
              </p>
              <p style={{ color: '#6b7f8f', fontSize: '0.85rem', margin: '0 0 1.5rem' }}>
                {niveau === 'danger'
                  ? 'Le chef est alerté. Mets toi en sécurité.'
                  : "L'alerte est visible sur la tablette du chef."}
              </p>

              <div style={{ background: '#fef3c7', border: '2px solid #fde047', borderRadius: '0.85rem', padding: '1rem 1.1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', textAlign: 'left', marginBottom: '1.25rem' }}>
                <Phone size={28} color="#92400e" style={{ flexShrink: 0 }} />
                <div>
                  <p style={{ margin: '0 0 0.2rem', fontWeight: 800, fontSize: '0.9rem', color: '#78350f' }}>
                    Appelle le chef maintenant
                  </p>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#92400e' }}>
                    L'alerte app ne remplace pas l'appel téléphonique direct.
                  </p>
                </div>
              </div>

              <button onClick={onClose}
                style={{ background: couleur, color: '#fff', border: 'none', borderRadius: '0.65rem', padding: '0.75rem 2.5rem', fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem' }}>
                Fermer
              </button>
            </div>
          )}

          {/* ── Étape blocage : Type ── */}
          {etape === 'type' && (
            <>
              {!worksite && (
                <div style={{ background: '#fef9c3', border: '1.5px solid #fde047', borderRadius: '0.75rem', padding: '0.85rem 1rem', fontSize: '0.85rem', color: '#713f12', fontWeight: 600 }}>
                  Tu n'es pas encore affecté à un chantier — le blocage ne peut pas être envoyé.
                </div>
              )}
              <div>
                <p style={{ margin: '0 0 0.5rem', fontWeight: 700, fontSize: '0.9rem' }}>Cause du blocage *</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {BLOCAGE_OPTIONS.map(o => (
                    <button key={o.value} onClick={() => setBlocageType(o.value)}
                      style={{
                        padding: '0.62rem 0.9rem', borderRadius: '0.6rem', border: '1.5px solid',
                        borderColor: blocageType === o.value ? '#ea580c' : '#d1dde6',
                        background:  blocageType === o.value ? '#fff7ed' : '#f8fafb',
                        color:       blocageType === o.value ? '#c2410c' : '#334155',
                        cursor: 'pointer', fontSize: '0.87rem', fontWeight: blocageType === o.value ? 700 : 400,
                        textAlign: 'left', width: '100%',
                      }}>
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                  {blocageType === 'autre' ? 'Précise le problème *' : 'Précisions (optionnel)'}
                </label>
                <textarea value={description} onChange={e => setDescription(e.target.value)}
                  placeholder={blocageType === 'autre' ? "Décris le problème en détail…" : "Informations complémentaires…"}
                  rows={2}
                  style={{
                    width: '100%', boxSizing: 'border-box', padding: '0.6rem', borderRadius: '0.5rem',
                    border: `1.5px solid ${blocageType === 'autre' ? '#fb923c' : '#d1dde6'}`,
                    fontSize: '0.9rem', fontFamily: 'inherit', resize: 'none',
                  }}
                />
              </div>

              <button onClick={() => setEtape('photo')} disabled={!peutContinuer}
                style={{
                  background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.75rem',
                  padding: '0.85rem', fontSize: '0.95rem', fontWeight: 700, cursor: peutContinuer ? 'pointer' : 'not-allowed',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                  opacity: peutContinuer ? 1 : 0.5,
                }}>
                <Camera size={20} /> Continuer — Prendre une photo
              </button>

              <button onClick={envoyer} disabled={sending || !worksite || !peutContinuer}
                style={{
                  background: 'none', color: '#ea580c', border: '1.5px solid #ea580c',
                  borderRadius: '0.75rem', padding: '0.7rem', fontSize: '0.88rem', fontWeight: 600,
                  cursor: peutContinuer ? 'pointer' : 'not-allowed', opacity: peutContinuer ? 1 : 0.5,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                }}>
                {sending ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : 'Signaler sans photo'}
              </button>

              {erreur && <p style={{ margin: 0, color: '#dc2626', fontSize: '0.85rem' }}>{erreur}</p>}

              <button onClick={() => { setNiveau(null); setEtape('choix') }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7f8f', fontSize: '0.85rem', padding: 0 }}>
                ← Retour
              </button>
            </>
          )}

          {/* ── Étape photo (pour les deux niveaux) ── */}
          {etape === 'photo' && (
            <>
              {/* Champ description pour urgence sécurité */}
              {niveau === 'danger' && (
                <div>
                  <p style={{ margin: '0 0 0.4rem', fontWeight: 700, fontSize: '0.9rem', color: '#7f1d1d' }}>
                    Décris brièvement le danger
                  </p>
                  <textarea value={description} onChange={e => setDescription(e.target.value)}
                    placeholder="Ex : chute, fuite, incendie, blessé…"
                    rows={2}
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '0.6rem', borderRadius: '0.5rem',
                      border: '1.5px solid #fca5a5', fontSize: '0.9rem', fontFamily: 'inherit', resize: 'none',
                    }}
                  />
                </div>
              )}

              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem' }}>
                Photo <span style={{ color: '#6b7f8f', fontWeight: 400 }}>(optionnelle)</span>
              </p>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#6b7f8f' }}>
                Une photo aide le chef à comprendre rapidement la situation.
              </p>

              {photoPreview ? (
                <div style={{ position: 'relative' }}>
                  <img src={photoPreview} alt="Aperçu" style={{ width: '100%', borderRadius: '0.65rem', maxHeight: '200px', objectFit: 'cover', display: 'block' }} />
                  <button onClick={() => { setPhotoFile(null); setPhotoPreview(null) }}
                    style={{ position: 'absolute', top: '0.5rem', right: '0.5rem', background: 'rgba(0,0,0,0.6)', border: 'none', borderRadius: '999px', padding: '0.3rem', cursor: 'pointer', color: '#fff', display: 'flex', lineHeight: 0 }}>
                    <X size={16} />
                  </button>
                </div>
              ) : (
                <label style={{ display: 'block', cursor: 'pointer' }}>
                  <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} style={{ display: 'none' }} />
                  <div style={{ border: `2px dashed ${couleur}`, borderRadius: '0.75rem', padding: '2rem 1rem', textAlign: 'center', background: fondCouleur }}>
                    <Camera size={40} color={couleur} style={{ margin: '0 auto 0.5rem', display: 'block' }} />
                    <p style={{ margin: 0, fontWeight: 700, color: couleur, fontSize: '0.9rem' }}>Prendre une photo</p>
                    <p style={{ margin: '0.3rem 0 0', color: '#9a3412', fontSize: '0.78rem' }}>Ou choisir depuis la galerie</p>
                  </div>
                </label>
              )}

              {erreur && <p style={{ margin: 0, color: '#dc2626', fontSize: '0.85rem' }}>{erreur}</p>}

              <button onClick={envoyer} disabled={sending || !worksite}
                style={{
                  background: couleur, color: '#fff', border: 'none', borderRadius: '0.75rem',
                  padding: '0.9rem', fontSize: '1rem', fontWeight: 700, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                  opacity: (sending || !worksite) ? 0.6 : 1, minHeight: '52px',
                }}>
                {sending
                  ? <Loader size={20} style={{ animation: 'spin 1s linear infinite' }} />
                  : <><AlertTriangle size={20} />
                    {niveau === 'danger' ? 'Alerter le chef maintenant' : 'Signaler le blocage'}
                  </>}
              </button>

              <button onClick={() => setEtape(niveau === 'danger' ? 'choix' : 'type')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7f8f', fontSize: '0.85rem', padding: 0 }}>
                ← Retour
              </button>
            </>
          )}
        </div>
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
