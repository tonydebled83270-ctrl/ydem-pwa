import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Wrench, Camera, HardHat, AlertTriangle, LogOut } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import UrgenceModal from '@/components/UrgenceModal'
import ViewSwitcher from '@/components/ViewSwitcher'
import OfflineBanner from '@/components/OfflineBanner'

export default function OperatorLayout() {
  const { user, signOut } = useAuth()
  const [showUrgence, setShowUrgence] = useState(false)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
      {/* En-tête */}
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="60" height="22" viewBox="0 0 140 52" fill="none" aria-label="Ydem">
            <text x="70" y="34" textAnchor="middle" fontFamily="system-ui" fontStyle="italic"
              fontWeight="700" fontSize="38" fill="#3FA0D6" letterSpacing="-1">Ydem</text>
          </svg>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ViewSwitcher current="operateur" />
          {/* Bouton urgence sécurité — accessible partout */}
          <button
            className="btn btn-danger"
            style={{ minHeight: '2.2rem', padding: '0.3rem 0.75rem', fontSize: '0.82rem', gap: '0.3rem' }}
            onClick={() => setShowUrgence(true)}
          >
            <AlertTriangle size={15} />
            Urgence
          </button>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
            {user?.name ?? 'Opérateur'}
          </span>
          <button onClick={signOut} title="Déconnexion"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}>
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <OfflineBanner />

      {/* Contenu de la page active */}
      <main className="page-content">
        <Outlet />
      </main>

      {/* Barre de navigation du bas — 4 onglets */}
      <nav className="bottom-nav" aria-label="Navigation opérateur">
        <NavLink to="/operateur/operation" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Wrench />
          <span>Mon opération</span>
        </NavLink>
        <NavLink to="/operateur/photos" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Camera />
          <span>Photos</span>
        </NavLink>
        <NavLink to="/operateur/chantier" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <HardHat />
          <span>Mon chantier</span>
        </NavLink>
        <NavLink to="/operateur/signaler" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <AlertTriangle />
          <span>Signaler</span>
        </NavLink>
      </nav>

      {/* Modal urgence sécurité */}
      {showUrgence && <UrgenceModal onClose={() => setShowUrgence(false)} />}
    </div>
  )
}
