import { useState, type FormEvent } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import logoYdem from '@/assets/logo-ydem.png'

export default function LoginPage() {
  const { signIn, profileError, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const [resetLoading, setResetLoading] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const err = await signIn(email.trim(), password)
    if (err) {
      setError('Email ou mot de passe incorrect.')
    }
    setLoading(false)
  }

  async function handleReset(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) { setError('Entre ton email d\'abord.'); return }
    setError(null)
    setResetLoading(true)
    await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setResetLoading(false)
    setResetSent(true)
  }

  return (
    <div
      style={{
        minHeight: '100svh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background: 'var(--color-ydem-bg)',
      }}
    >
      {/* Logo */}
      <div style={{ marginBottom: '2.5rem', textAlign: 'center' }}>
        <img src={logoYdem} alt="Ydem" style={{ height: '72px', objectFit: 'contain' }} />
        <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.9rem', margin: '0.75rem 0 0' }}>
          Carnet de chantier numérique
        </p>
      </div>

      {/* Formulaire */}
      <form
        onSubmit={resetMode ? handleReset : handleSubmit}
        style={{
          width: '100%',
          maxWidth: '400px',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>

          {resetMode && (
            <div>
              <p style={{ margin: '0 0 0.5rem', fontWeight: 700, fontSize: '1rem' }}>Réinitialiser le mot de passe</p>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)', lineHeight: 1.5 }}>
                Entre ton email. Tu recevras un lien pour choisir un nouveau mot de passe.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="email"
              style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem', fontSize: '0.9rem' }}
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className="input"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="prenom.nom@ydem.fr"
            />
          </div>

          {!resetMode && (
            <div>
              <label
                htmlFor="password"
                style={{ display: 'block', fontWeight: 600, marginBottom: '0.4rem', fontSize: '0.9rem' }}
              >
                Mot de passe
              </label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                className="input"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>
          )}

          {error && (
            <p role="alert" style={{ color: 'var(--color-alerte-rouge)', fontSize: '0.9rem', margin: 0, padding: '0.5rem 0.75rem', background: '#fee2e2', borderRadius: '0.5rem' }}>
              {error}
            </p>
          )}

          {resetSent && (
            <div role="status" style={{ fontSize: '0.88rem', padding: '0.75rem', background: '#dcfce7', border: '1px solid #86efac', borderRadius: '0.5rem', color: '#14532d', fontWeight: 600 }}>
              Email envoyé ! Vérifie ta boîte mail et clique sur le lien pour choisir un nouveau mot de passe.
            </div>
          )}

          {profileError && !error && (
            <div role="alert" style={{ fontSize: '0.85rem', padding: '0.75rem', background: '#fef9c3', border: '1px solid #fde047', borderRadius: '0.5rem' }}>
              <strong>Compte reconnu, mais profil introuvable.</strong>
              <p style={{ margin: '0.4rem 0 0' }}>
                Tu dois d'abord lancer les fichiers SQL dans Supabase :<br />
                <strong>SQL Editor → schema.sql → Run</strong><br />
                <strong>SQL Editor → seed.sql → Run</strong>
              </p>
              <button
                type="button"
                style={{ marginTop: '0.5rem', background: 'none', border: 'none', color: 'var(--color-ydem)', cursor: 'pointer', padding: 0, fontSize: '0.85rem', textDecoration: 'underline' }}
                onClick={() => signOut()}
              >
                Se déconnecter
              </button>
            </div>
          )}

          {!resetMode && (
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', textAlign: 'center', lineHeight: 1.4 }}>
              L'app se souviendra de toi sur cet appareil.
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-lg btn-full"
            disabled={loading}
            style={{ marginTop: '0.25rem' }}
          >
            {resetMode
              ? (resetLoading ? 'Envoi…' : 'Envoyer le lien')
              : (loading ? 'Connexion…' : 'Se connecter')}
          </button>

          {!resetSent && (
            <button
              type="button"
              onClick={() => { setResetMode(v => !v); setError(null); setResetSent(false) }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-ydem)', fontSize: '0.85rem', padding: 0, textDecoration: 'underline', alignSelf: 'center' }}
            >
              {resetMode ? '← Retour à la connexion' : 'Mot de passe oublié ?'}
            </button>
          )}
        </div>
      </form>

      {/* Comptes de démonstration — visibles uniquement en développement local */}
      {import.meta.env.DEV && (
        <div style={{ marginTop: '2rem', width: '100%', maxWidth: '400px', background: '#fef9c3', border: '1px solid #fde047', borderRadius: '0.75rem', padding: '1rem', fontSize: '0.85rem' }}>
          <p style={{ fontWeight: 700, margin: '0 0 0.5rem', color: '#713f12' }}>Comptes de démo (dev uniquement)</p>
          {[
            { label: 'Admin',       email: 'admin@ydem.fr',     pwd: 'Ydem2024!' },
            { label: 'Chef',        email: 'chef@ydem.fr',      pwd: 'Ydem2024!' },
            { label: 'Direction',   email: 'direction@ydem.fr', pwd: 'Ydem2024!' },
            { label: 'Opérateur 1', email: 'op1@ydem.fr',       pwd: 'Ydem2024!' },
            { label: 'Opérateur 2', email: 'op2@ydem.fr',       pwd: 'Ydem2024!' },
          ].map(u => (
            <div key={u.email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.3rem 0', borderTop: '1px solid #fde047' }}>
              <span style={{ fontWeight: 600, color: '#92400e', minWidth: '90px' }}>{u.label}</span>
              <button
                type="button"
                style={{ background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', color: '#1e40af', textDecoration: 'underline', fontSize: '0.83rem', padding: 0 }}
                onClick={() => { setEmail(u.email); setPassword(u.pwd) }}
              >
                {u.email}
              </button>
            </div>
          ))}
          <p style={{ margin: '0.5rem 0 0', color: '#713f12' }}>Mot de passe : <strong>Ydem2024!</strong></p>
        </div>
      )}

    </div>
  )
}
