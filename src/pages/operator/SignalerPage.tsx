import { useState } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { Info, AlertTriangle, CheckCircle, Loader, Package, Wrench } from 'lucide-react'

type Niveau = 1 | 2

const KIND_OPTIONS = [
  { value: 'info',     label: 'Information générale', icon: Info },
  { value: 'materiel', label: 'Besoin de matériel',   icon: Package },
  { value: 'panne',    label: 'Panne / problème',     icon: Wrench },
] as const

export default function SignalerPage() {
  const { user } = useAuth()
  const { worksite } = useWorksite()

  const [niveau,      setNiveau]      = useState<Niveau | null>(null)
  const [kind,        setKind]        = useState<'info'|'materiel'|'panne'>('info')
  const [article,     setArticle]     = useState('')
  const [qty,         setQty]         = useState('')
  const [description, setDescription] = useState('')
  const [saving,      setSaving]      = useState(false)
  const [ok,          setOk]          = useState(false)
  const [erreur,      setErreur]      = useState('')

  async function envoyer() {
    if (!user || !worksite) return
    setSaving(true); setErreur('')

    const { error } = await supabase.from('requests').insert({
      user_id:     user.id,
      worksite_id: worksite.id,
      level:       niveau,
      kind:        niveau === 2 ? 'panne' : kind,
      article:     article.trim() || null,
      qty:         qty ? parseFloat(qty) : null,
      description: description.trim() || null,
    })

    setSaving(false)
    if (error) { setErreur("Impossible d'envoyer. Réessaie."); return }
    setOk(true)
    setTimeout(() => {
      setOk(false); setNiveau(null)
      setDescription(''); setArticle(''); setQty(''); setKind('info')
    }, 2500)
  }

  if (ok) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem', textAlign: 'center' }}>
      <CheckCircle size={56} color="#16a34a" />
      <p style={{ fontWeight: 700, fontSize: '1.1rem', margin: 0 }}>Signalement envoyé !</p>
      <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: 0 }}>Le chef en sera informé.</p>
    </div>
  )

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Signaler</h1>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
        Pour une urgence sécurité, utilise le bouton rouge en haut de l'écran.
      </p>

      {/* Choix du niveau */}
      {!niveau && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <p style={{ margin: '0 0 0.25rem', fontWeight: 600 }}>Quel type de signalement ?</p>

          <button
            onClick={() => setNiveau(1)}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: '0.85rem',
              background: '#e8f4fc', border: '2px solid var(--color-ydem)', borderRadius: '0.85rem',
              padding: '1rem', cursor: 'pointer', textAlign: 'left', width: '100%',
            }}
          >
            <Info size={26} color="#1e7aad" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            <div>
              <p style={{ margin: 0, fontWeight: 700, color: '#1e7aad', fontSize: '1rem' }}>Niveau 1 — Information / Besoin</p>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#1e4c7a' }}>
                Matériel manquant, information à transmettre, demande non urgente.
              </p>
            </div>
          </button>

          <button
            onClick={() => setNiveau(2)}
            style={{
              display: 'flex', alignItems: 'flex-start', gap: '0.85rem',
              background: '#fff7ed', border: '2px solid #fb923c', borderRadius: '0.85rem',
              padding: '1rem', cursor: 'pointer', textAlign: 'left', width: '100%',
            }}
          >
            <AlertTriangle size={26} color="#ea580c" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            <div>
              <p style={{ margin: 0, fontWeight: 700, color: '#ea580c', fontSize: '1rem' }}>Niveau 2 — Blocage chantier</p>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#7c2d12' }}>
                Le travail est bloqué. Le chef doit intervenir rapidement.
              </p>
            </div>
          </button>
        </div>
      )}

      {/* Formulaire niveau 1 */}
      {niveau === 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button
            onClick={() => setNiveau(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-texte-doux)', fontSize: '0.85rem', padding: 0, textAlign: 'left' }}
          >
            ← Retour
          </button>

          <div style={{ background: '#e8f4fc', borderRadius: '0.75rem', padding: '0.65rem 0.9rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Info size={18} color="#1e7aad" />
            <span style={{ fontWeight: 700, color: '#1e7aad', fontSize: '0.9rem' }}>Information / Besoin</span>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Type</label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {KIND_OPTIONS.map(o => {
                const Icon = o.icon
                return (
                  <button
                    key={o.value}
                    onClick={() => setKind(o.value)}
                    style={{
                      padding: '0.4rem 0.85rem', borderRadius: '999px', border: '1.5px solid',
                      borderColor: kind === o.value ? 'var(--color-ydem)' : 'var(--color-bordure)',
                      background:  kind === o.value ? 'var(--color-ydem-light)' : 'var(--color-fond)',
                      color:       kind === o.value ? 'var(--color-ydem-dark)' : 'var(--color-texte)',
                      cursor: 'pointer', fontSize: '0.82rem', fontWeight: kind === o.value ? 700 : 400,
                      display: 'flex', alignItems: 'center', gap: '0.3rem',
                    }}
                  >
                    <Icon size={14} /> {o.label}
                  </button>
                )
              })}
            </div>
          </div>

          {kind === 'materiel' && (
            <>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Quel article ?</label>
                <input className="input" value={article} onChange={e => setArticle(e.target.value)}
                  placeholder="Ex : Buses de sablage, gants nitrile…" />
              </div>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Quantité</label>
                <input className="input" type="number" min="1" value={qty} onChange={e => setQty(e.target.value)}
                  placeholder="Ex : 4" style={{ maxWidth: '120px' }} />
              </div>
            </>
          )}

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              {kind === 'panne' ? 'Décris la panne *' : 'Commentaire (optionnel)'}
            </label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder={kind === 'panne' ? "Ex : La pompe fait un bruit anormal depuis ce matin…" : "Précisions supplémentaires…"}
              rows={3}
              style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.9rem', resize: 'vertical', fontFamily: 'inherit' }}
            />
          </div>

          {erreur && <p style={{ margin: 0, color: 'var(--color-alerte-rouge)', fontSize: '0.85rem' }}>{erreur}</p>}

          <button
            className="btn btn-primary btn-lg btn-full"
            onClick={envoyer}
            disabled={saving || !worksite || (kind === 'panne' && !description.trim())}
          >
            {saving ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : 'Envoyer au chef'}
          </button>
        </div>
      )}

      {/* Formulaire niveau 2 */}
      {niveau === 2 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button
            onClick={() => setNiveau(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-texte-doux)', fontSize: '0.85rem', padding: 0, textAlign: 'left' }}
          >
            ← Retour
          </button>

          <div style={{ background: '#fff7ed', borderRadius: '0.75rem', padding: '0.75rem 0.9rem', border: '1px solid #fb923c' }}>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <AlertTriangle size={18} color="#ea580c" />
              <span style={{ fontWeight: 700, color: '#ea580c', fontSize: '0.9rem' }}>Blocage chantier</span>
            </div>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: '#7c2d12' }}>
              Le chef sera informé immédiatement. Décris le problème précisément.
            </p>
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Décris le blocage *</label>
            <textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ex : Le compresseur est en panne, impossible de démarrer le sablage…"
              rows={4}
              style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', borderRadius: '0.5rem', border: '1.5px solid #fb923c', fontSize: '0.9rem', resize: 'vertical', fontFamily: 'inherit' }}
            />
          </div>

          {erreur && <p style={{ margin: 0, color: 'var(--color-alerte-rouge)', fontSize: '0.85rem' }}>{erreur}</p>}

          <button
            onClick={envoyer}
            disabled={saving || !worksite || !description.trim()}
            style={{
              background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.75rem',
              padding: '0.9rem', fontSize: '1rem', fontWeight: 700, cursor: !description.trim() ? 'not-allowed' : 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
              opacity: !description.trim() ? 0.6 : 1,
            }}
          >
            {saving
              ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
              : <><AlertTriangle size={18} /> Signaler le blocage</>}
          </button>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
