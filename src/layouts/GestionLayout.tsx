import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, AlertCircle, BookOpen, Container,
  LogOut, Layers, Users, CalendarRange, ShieldCheck,
  MoreHorizontal, X, ClipboardList, PauseOctagon,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import ViewSwitcher from '@/components/ViewSwitcher'
import OfflineBanner from '@/components/OfflineBanner'
import BlockageBanner from '@/components/BlockageBanner'
import logoYdem from '@/assets/logo-ydem.png'

export default function GestionLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [showPlus, setShowPlus] = useState(false)

  function goTo(path: string) {
    navigate(path)
    setShowPlus(false)
  }

  const isAdmin = user?.role === 'admin'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
      {/* En-tête */}
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <img src={logoYdem} alt="Ydem" style={{ height: '36px', objectFit: 'contain' }} />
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
      <BlockageBanner />

      {/* Contenu */}
      <main className="page-content">
        <Outlet />
      </main>

      {/* Barre du bas — 5 onglets */}
      <nav className="bottom-nav" aria-label="Navigation direction">
        <NavLink to="/direction/vue-ensemble" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <LayoutDashboard />
          <span>Chantiers</span>
        </NavLink>
        <NavLink to="/direction/equipe" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Users />
          <span>Équipe</span>
        </NavLink>
        <NavLink to="/direction/reserves" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <AlertCircle />
          <span>Réserves</span>
        </NavLink>
        <NavLink to="/direction/recap-hebdo" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <CalendarRange />
          <span>Récap</span>
        </NavLink>
        <button
          onClick={() => setShowPlus(v => !v)}
          className={`bottom-nav-item${showPlus ? ' active' : ''}`}
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
        >
          <MoreHorizontal />
          <span>Plus</span>
        </button>
      </nav>

      {/* Tiroir "Plus" */}
      {showPlus && (
        <>
          {/* Fond semi-transparent */}
          <div
            onClick={() => setShowPlus(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 150, background: 'rgba(0,0,0,0.35)' }}
          />
          {/* Tiroir */}
          <div style={{
            position: 'fixed', bottom: 'calc(4rem + env(safe-area-inset-bottom))', left: 0, right: 0,
            zIndex: 160, background: 'var(--color-surface)',
            borderRadius: '1.25rem 1.25rem 0 0',
            boxShadow: '0 -4px 24px rgba(0,0,0,0.15)',
            padding: '0.75rem 1rem 1.25rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Navigation
              </span>
              <button onClick={() => setShowPlus(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem', lineHeight: 0 }}>
                <X size={18} color="var(--color-texte-doux)" />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              {[
                { icon: <PauseOctagon size={20} />,  label: 'Blocages',          path: '/direction/blocages' },
                { icon: <Container size={20} />,     label: 'Conteneurs',        path: '/direction/conteneurs' },
                { icon: <BookOpen size={20} />,      label: 'Journal',           path: '/direction/journal' },
                { icon: <Layers size={20} />,        label: 'Types de chantier', path: '/direction/types-chantier' },
                { icon: <ClipboardList size={20} />, label: 'Checklists',        path: '/direction/checklists' },
                ...(isAdmin ? [{ icon: <ShieldCheck size={20} />, label: 'Administration', path: '/direction/admin' }] : []),
              ].map(item => (
                <button key={item.path} onClick={() => goTo(item.path)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.65rem',
                    padding: '0.85rem 1rem', borderRadius: '0.75rem',
                    background: 'var(--color-fond)', border: '1.5px solid var(--color-bordure)',
                    cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ color: 'var(--color-ydem-dark)', flexShrink: 0 }}>{item.icon}</span>
                  <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-texte)' }}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
