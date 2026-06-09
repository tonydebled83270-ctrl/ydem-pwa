import { NavLink, Outlet } from 'react-router-dom'
import { HardHat, CheckSquare, Users, FileText, Bell, LogOut } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'

export default function ChefLayout() {
  const { user, signOut } = useAuth()

  /* Nombre de demandes en attente — sera branché sur Supabase en Phase 4 */
  const demandesEnAttente = 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
      {/* En-tête avec cloche de notification */}
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="60" height="22" viewBox="0 0 140 52" fill="none" aria-label="Ydem">
            <text x="70" y="34" textAnchor="middle" fontFamily="system-ui" fontStyle="italic"
              fontWeight="700" fontSize="38" fill="#3FA0D6" letterSpacing="-1">Ydem</text>
          </svg>
          <span
            style={{
              fontSize: '0.75rem',
              background: 'var(--color-ydem-light)',
              color: 'var(--color-ydem-dark)',
              padding: '0.15rem 0.5rem',
              borderRadius: '999px',
              fontWeight: 600,
            }}
          >
            Chef
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
            {user?.name ?? 'Chef'}
          </span>
          <button onClick={signOut} title="Déconnexion"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}>
            <LogOut size={18} />
          </button>
          {/* Cloche avec badge si des demandes sont en attente */}
          <button
            style={{
              position: 'relative',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '0.25rem',
              color: 'var(--color-texte)',
            }}
            aria-label={`${demandesEnAttente} demande(s) en attente`}
          >
            <Bell size={22} />
            {demandesEnAttente > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  background: 'var(--color-alerte-rouge)',
                  color: '#fff',
                  borderRadius: '999px',
                  fontSize: '0.65rem',
                  fontWeight: 700,
                  minWidth: '1rem',
                  height: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 0.2rem',
                }}
              >
                {demandesEnAttente}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Contenu de la page active */}
      <main className="page-content">
        <Outlet />
      </main>

      {/* Barre de navigation du bas — 4 onglets */}
      <nav className="bottom-nav" aria-label="Navigation chef">
        <NavLink to="/chef/chantier" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <HardHat />
          <span>Le chantier</span>
        </NavLink>
        <NavLink to="/chef/valider" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <CheckSquare />
          <span>Valider</span>
        </NavLink>
        <NavLink to="/chef/equipe" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Users />
          <span>Équipe & heures</span>
        </NavLink>
        <NavLink to="/chef/rapport" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <FileText />
          <span>Rapport</span>
        </NavLink>
      </nav>
    </div>
  )
}
