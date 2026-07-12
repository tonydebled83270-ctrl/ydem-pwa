import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { useWorksite } from '@/hooks/useWorksite'
import { AlertTriangle, X, CheckCircle, Loader } from 'lucide-react'

interface Props {
  onClose: () => void
}

export default function UrgenceModal({ onClose }: Props) {
  const { user } = useAuth()
  const { worksite } = useWorksite()
  const [description, setDescription] = useState('')
  const [confirme,   setConfirme]   = useState(false)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  async function envoyer() {
    if (!user || !worksite) return
    setSending(true)
    await supabase.from('requests').insert({
      user_id:     user.id,
      worksite_id: worksite.id,
      level:       3,
      kind:        'securite',
      description: description.trim() || 'Urgence sécurité signalée',
    })
    setSending(false)
    setSent(true)
    setTimeout(() => onClose(), 3000)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
      <div style={{ background: '#fff', width: '100%', maxWidth: '420px', borderRadius: '1rem', overflow: 'hidden', border: '3px solid #dc2626' }}>

        <div style={{ background: '#dc2626', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={24} color="#fff" />
            <span style={{ color: '#fff', fontWeight: 800, fontSize: '1.1rem' }}>URGENCE SÉCURITÉ</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#fff', padding: '0.25rem' }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {sent ? (
            <div style={{ textAlign: 'center', padding: '1.5rem 0' }}>
              <CheckCircle size={52} color="#16a34a" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
              <p style={{ fontWeight: 700, fontSize: '1.1rem', margin: 0 }}>Urgence signalée !</p>
              <p style={{ color: '#6b7f8f', fontSize: '0.85rem', margin: '0.5rem 0 0' }}>
                L'alerte est visible sur la tablette du chef. Reste en sécurité.
              </p>
            </div>
          ) : (
            <>
              <div style={{ background: '#fee2e2', borderRadius: '0.65rem', padding: '0.75rem', border: '1px solid #fca5a5' }}>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#991b1b', fontWeight: 600 }}>
                  Utilise ce bouton uniquement en cas de danger réel pour toi ou un collègue.
                </p>
                <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#991b1b' }}>
                  L'alerte sera immédiatement visible sur la tablette du chef.
                </p>
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                  Décris rapidement la situation
                </label>
                <textarea
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Ex : Chute d'objet, fuite de gaz, opérateur blessé…"
                  rows={3}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', borderRadius: '0.5rem', border: '1.5px solid #fca5a5', fontSize: '0.9rem', resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>

              <button
                onClick={() => setConfirme(c => !c)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.65rem',
                  background: 'none', border: 'none', cursor: 'pointer',
                  padding: '0.5rem 0', textAlign: 'left', width: '100%',
                }}
              >
                <div style={{
                  width: '20px', height: '20px', borderRadius: '4px', flexShrink: 0,
                  border: `2px solid ${confirme ? '#dc2626' : '#d1d5db'}`,
                  background: confirme ? '#dc2626' : '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {confirme && <span style={{ color: '#fff', fontSize: '13px', lineHeight: 1 }}>✓</span>}
                </div>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#991b1b', lineHeight: 1.4 }}>
                  Je confirme qu'il s'agit d'un danger réel et immédiat pour moi ou un collègue
                </span>
              </button>

              <button
                onClick={envoyer}
                disabled={sending || !worksite || !confirme}
                style={{
                  background: '#dc2626', color: '#fff', border: 'none', borderRadius: '0.75rem',
                  padding: '1rem', fontSize: '1rem', fontWeight: 800,
                  cursor: sending || !worksite || !confirme ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                  opacity: sending || !worksite || !confirme ? 0.5 : 1,
                }}
              >
                {sending
                  ? <Loader size={20} style={{ animation: 'spin 1s linear infinite' }} />
                  : <><AlertTriangle size={20} /> SIGNALER L'URGENCE</>}
              </button>
            </>
          )}
        </div>
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
