import { useState, type FormEvent } from 'react'
import { useAuth } from '@/contexts/AuthContext'

export default function LoginPage() {
  const { signIn, profileError, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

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
        <svg width="140" height="52" viewBox="0 0 140 52" fill="none" aria-label="Ydem">
          {/* Swoosh ovale */}
          <ellipse cx="70" cy="42" rx="65" ry="7" stroke="#3FA0D6" strokeWidth="2.5" fill="none" opacity="0.35" />
          {/* Mot Ydem en italique */}
          <text
            x="70"
            y="34"
            textAnchor="middle"
            fontFamily="system-ui, sans-serif"
            fontStyle="italic"
            fontWeight="700"
            fontSize="38"
            fill="#3FA0D6"
            letterSpacing="-1"
          >
            Ydem
          </text>
        </svg>
        <p style={{ color: 'var(--color-texte-doux)', fontSize: '0.9rem', margin: '0.5rem 0 0' }}>
          Carnet de chantier numérique
        </p>
      </div>

      {/* Formulaire */}
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: '400px',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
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

          {error && (
            <p role="alert" style={{ color: 'var(--color-alerte-rouge)', fontSize: '0.9rem', margin: 0, padding: '0.5rem 0.75rem', background: '#fee2e2', borderRadius: '0.5rem' }}>
              {error}
            </p>
          )}

          {/* Connexion réussie mais profil manquant = SQL pas encore lancé */}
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

          <button
            type="submit"
            className="btn btn-primary btn-lg btn-full"
            disabled={loading}
            style={{ marginTop: '0.25rem' }}
          >
            {loading ? 'Connexion…' : 'Se connecter'}
          </button>
        </div>
      </form>

      {/* Note de démo — À SUPPRIMER EN PRODUCTION */}
      <div
        style={{
          marginTop: '2rem',
          padding: '0.75rem 1rem',
          background: '#fef9c3',
          border: '1px solid #fde047',
          borderRadius: '0.75rem',
          maxWidth: '400px',
          width: '100%',
          fontSize: '0.8rem',
          color: '#713f12',
        }}
      >
        <strong>⚠️ Données de démonstration — À supprimer en production</strong>
        <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.25rem' }}>
          <li>Opérateur : <code>op1@ydem.fr</code> / <code>demo1234</code></li>
          <li>Chef : <code>chef@ydem.fr</code> / <code>demo1234</code> — PIN : <code>1234</code></li>
          <li>Direction : <code>direction@ydem.fr</code> / <code>demo1234</code></li>
          <li>Admin : <code>admin@ydem.fr</code> / <code>demo1234</code></li>
        </ul>
      </div>
    </div>
  )
}
