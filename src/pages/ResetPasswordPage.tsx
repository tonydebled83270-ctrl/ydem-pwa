import { useState, type FormEvent, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useNavigate } from 'react-router-dom'
import logoYdem from '@/assets/logo-ydem.png'

export default function ResetPasswordPage() {
  const [password,  setPassword]  = useState('')
  const [confirm,   setConfirm]   = useState('')
  const [error,     setError]     = useState<string | null>(null)
  const [loading,   setLoading]   = useState(false)
  const [done,      setDone]      = useState(false)
  const [validLink, setValidLink] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    // Supabase injecte la session via le fragment URL après le clic sur le lien email
    supabase.auth.getSession().then(({ data: { session } }) => {
      setValidLink(!!session)
    })
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (password !== confirm) { setError('Les mots de passe ne correspondent pas.'); return }
    if (password.length < 8)  { setError('Le mot de passe doit faire au moins 8 caractères.'); return }
    setError(null)
    setLoading(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (err) { setError('Erreur lors de la mise à jour. Réessaie ou demande un nouveau lien.'); return }
    setDone(true)
    setTimeout(() => navigate('/connexion'), 3000)
  }

  return (
    <div style={{ minHeight: '100svh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1.5rem', background: 'var(--color-ydem-bg)' }}>
      <div style={{ marginBottom: '2rem', textAlign: 'center' }}>
        <img src={logoYdem} alt="Ydem" style={{ height: '60px', objectFit: 'contain' }} />
      </div>

      <div className="card" style={{ width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: '1.05rem' }}>Nouveau mot de passe</p>

        {!validLink ? (
          <div style={{ fontSize: '0.88rem', color: 'var(--color-texte-doux)', lineHeight: 1.5 }}>
            <p style={{ margin: 0 }}>Le lien est invalide ou expiré.</p>
            <button
              onClick={() => navigate('/connexion')}
              style={{ marginTop: '0.75rem', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-ydem)', fontSize: '0.85rem', textDecoration: 'underline', padding: 0 }}
            >
              Retour à la connexion
            </button>
          </div>
        ) : done ? (
          <div style={{ fontSize: '0.88rem', padding: '0.75rem', background: '#dcfce7', border: '1px solid #86efac', borderRadius: '0.5rem', color: '#14532d', fontWeight: 600 }}>
            Mot de passe mis à jour ! Redirection vers la connexion…
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem', fontSize: '0.9rem' }}>
                Nouveau mot de passe
              </label>
              <input
                type="password"
                required
                className="input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Min. 8 caractères"
                autoComplete="new-password"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem', fontSize: '0.9rem' }}>
                Confirmer le mot de passe
              </label>
              <input
                type="password"
                required
                className="input"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="Répète le mot de passe"
                autoComplete="new-password"
              />
            </div>
            {error && (
              <p role="alert" style={{ color: 'var(--color-alerte-rouge)', fontSize: '0.88rem', margin: 0, padding: '0.5rem 0.75rem', background: '#fee2e2', borderRadius: '0.5rem' }}>
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={loading}>
              {loading ? 'Enregistrement…' : 'Enregistrer le mot de passe'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
