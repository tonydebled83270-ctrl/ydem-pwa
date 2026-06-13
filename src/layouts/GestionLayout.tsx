import { NavLink, Outlet } from 'react-router-dom'
import { LayoutDashboard, AlertCircle, BookOpen, Container, LogOut, Layers } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import ViewSwitcher from '@/components/ViewSwitcher'
import OfflineBanner from '@/components/OfflineBanner'

export default function GestionLayout() {
  const { user, signOut } = useAuth()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
      {/* En-tête */}
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <svg width="60" height="22" viewBox="0 0 140 52" fill="none" aria-label="Ydem">
            <text x="70" y="34" textAnchor="middle" fontFamily="system-ui" fontStyle="italic"
              fontWeight="700" fontSize="38" fill="#3FA0D6" letterSpacing="-1">Ydem</text>
          </svg>
          <span style={{ fontSize: '0.75rem', background: '#f3e8ff', color: '#7c3aed', padding: '0.15rem 0.5rem', borderRadius: '999px', fontWeight: 600 }}>
            Direction
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <ViewSwitcher current="direction" />
          <span style={{ fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
            {user?.name ?? 'Direction'}
          </span>
          <button onClick={signOut} title="Déconnexion"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}>
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <OfflineBanner />

      {/* Contenu */}
      <main className="page-content">
        <Outlet />
      </main>

      {/* Barre du bas — 4 onglets */}
      <nav className="bottom-nav" aria-label="Navigation direction">
        <NavLink to="/direction/vue-ensemble" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <LayoutDashboard />
          <span>Chantiers</span>
        </NavLink>
        <NavLink to="/direction/conteneurs" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Container />
          <span>Conteneurs</span>
        </NavLink>
        <NavLink to="/direction/reserves" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <AlertCircle />
          <span>Réserves</span>
        </NavLink>
        <NavLink to="/direction/types-chantier" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Layers />
          <span>Types</span>
        </NavLink>
        <NavLink to="/direction/journal" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <BookOpen />
          <span>Journal</span>
        </NavLink>
      </nav>
    </div>
  )
}
