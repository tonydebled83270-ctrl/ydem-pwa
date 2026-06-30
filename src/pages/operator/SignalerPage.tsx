import { useState } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { Info, CheckCircle, Loader, Package, Wrench } from 'lucide-react'

const KIND_OPTIONS = [
  { value: 'info',     label: 'Information générale', icon: Info },
  { value: 'materiel', label: 'Besoin de matériel',   icon: Package },
  { value: 'panne',    label: 'Panne / problème',     icon: Wrench },
] as const

export default function SignalerPage() {
  const { user }     = useAuth()
  const { worksite } = useWorksite()

  const [kind,        setKind]        = useState<'info'|'materiel'|'panne'>('info')
  const [article,     setArticle]     = useState('')
  const [qty,         setQty]         = useState('')
  const [description, setDescription] = useState('')
  const [saving,      setSaving]      = useState(false)
  const [ok,          setOk]          = useState(false)
  const [erreur,      setErreur]      = useState('')

  function reset() {
    setKind('info'); setArticle(''); setQty(''); setDescription(''); setErreur('')
  }

  async function envoyer() {
    if (!user || !worksite) return
    setSaving(true); setErreur('')
    const { error } = await supabase.from('requests').insert({
      user_id:     user.id,
      worksite_id: worksite.id,
      level:       1,
      kind,
      article:     article.trim() || null,
      qty:         qty ? parseFloat(qty) : null,
      description: description.trim() || null,
    })
    setSaving(false)
    if (error) { setErreur("Impossible d'envoyer. Réessaie."); return }
    setOk(true)
    setTimeout(() => { setOk(false); reset() }, 4000)
  }

  if (ok) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', gap: '1rem', textAlign: 'center' }}>
      <CheckCircle size={56} color="#16a34a" />
      <p style={{ fontWeight: 700, fontSize: '1.1rem', margin: 0 }}>Signalement envoyé !</p>
      <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: 0 }}>Le chef en sera informé.</p>
    </div>
  )

  if (!worksite) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', gap: '0.75rem', textAlign: 'center', padding: '2rem' }}>
      <p style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>Aucun chantier actif</p>
      <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: 0 }}>
        Tu n'es pas encore affecté à un chantier. Demande à ton chef de t'affecter.
      </p>
    </div>
  )

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.25rem' }}>Signaler</h1>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)', lineHeight: 1.4 }}>
        Pour information ou besoin non urgent. Pour stopper le chantier, utilise le bouton <strong>Arrêt</strong> en haut à droite.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

        {/* Bandeau info */}
        <div style={{ background: '#e8f4fc', borderRadius: '0.75rem', padding: '0.65rem 0.9rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Info size={18} color="#1e7aad" />
          <span style={{ fontWeight: 700, color: '#1e7aad', fontSize: '0.9rem' }}>Information / Besoin</span>
        </div>

        {/* Type */}
        <div>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Type</label>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {KIND_OPTIONS.map(o => {
              const Icon = o.icon
              return (
                <button key={o.value} onClick={() => setKind(o.value)}
                  style={{
                    padding: '0.4rem 0.85rem', borderRadius: '999px', border: '1.5px solid',
                    borderColor: kind === o.value ? 'var(--color-ydem)' : 'var(--color-bordure)',
                    background:  kind === o.value ? 'var(--color-ydem-light)' : 'var(--color-fond)',
                    color:       kind === o.value ? 'var(--color-ydem-dark)' : 'var(--color-texte)',
                    cursor: 'pointer', fontSize: '0.82rem', fontWeight: kind === o.value ? 700 : 400,
                    display: 'flex', alignItems: 'center', gap: '0.3rem',
                  }}>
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
          <textarea value={description} onChange={e => setDescription(e.target.value)}
            placeholder={kind === 'panne' ? "Ex : La pompe fait un bruit anormal depuis ce matin…" : "Précisions supplémentaires…"}
            rows={3}
            style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.9rem', resize: 'vertical', fontFamily: 'inherit' }}
          />
        </div>

        {erreur && <p style={{ margin: 0, color: 'var(--color-alerte-rouge)', fontSize: '0.85rem' }}>{erreur}</p>}

        <button className="btn btn-primary btn-lg btn-full" onClick={envoyer}
          disabled={saving || !worksite || (kind === 'panne' && !description.trim())}>
          {saving ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : 'Envoyer au chef'}
        </button>
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
