import { useState, useEffect } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { HardHat, CheckSquare, Users, FileText, Package, LogOut, AlertTriangle } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import UrgenceModal from '@/components/UrgenceModal'
import ViewSwitcher from '@/components/ViewSwitcher'
import OfflineBanner from '@/components/OfflineBanner'
import logoYdem from '@/assets/logo-ydem.png'

export default function ChefLayout() {
  const { user, signOut } = useAuth()
  const [pendingCount, setPendingCount] = useState(0)
  const [showUrgence,  setShowUrgence]  = useState(false)

  useEffect(() => {
    async function loadCount() {
      const { count } = await supabase
        .from('requests')
        .select('id', { count: 'exact', head: true })
        .eq('handled', false)
      setPendingCount(count ?? 0)
    }
    loadCount()
    const timer = setInterval(loadCount, 30_000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>

      {/* En-tête */}
      <header className="page-header" style={{ padding: '0.5rem 1rem', minHeight: '56px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <img src={logoYdem} alt="Ydem" style={{ height: '38px', objectFit: 'contain' }} />
          <span style={{ fontSize: '0.75rem', background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', padding: '0.2rem 0.6rem', borderRadius: '999px', fontWeight: 700 }}>
            Chef
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ViewSwitcher current="chef" />
          <button
            className="btn btn-danger"
            style={{ minHeight: '2.4rem', padding: '0.4rem 0.85rem', fontSize: '0.85rem', gap: '0.35rem' }}
            onClick={() => setShowUrgence(true)}
          >
            <AlertTriangle size={16} />
            Urgence
          </button>
          <span style={{ fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
            {user?.name ?? 'Chef'}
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

      {/* Barre du bas — 5 onglets */}
      <nav className="bottom-nav" aria-label="Navigation chef">
        <NavLink
          to="/chef/chantier"
          className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}
        >
          <span style={{ position: 'relative', display: 'inline-flex' }}>
            <HardHat />
            {pendingCount > 0 && (
              <span style={{
                position: 'absolute', top: '-6px', right: '-8px',
                background: 'var(--color-alerte-rouge)', color: '#fff',
                borderRadius: '999px', fontSize: '0.6rem', fontWeight: 800,
                minWidth: '1rem', height: '1rem',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '0 0.2rem', lineHeight: 1,
              }}>
                {pendingCount > 9 ? '9+' : pendingCount}
              </span>
            )}
          </span>
          <span>Chantier</span>
        </NavLink>

        <NavLink to="/chef/valider" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <CheckSquare />
          <span>Valider</span>
        </NavLink>
        <NavLink to="/chef/equipe" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Users />
          <span>Équipe</span>
        </NavLink>
        <NavLink to="/chef/consommables" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Package />
          <span>Consommables</span>
        </NavLink>
        <NavLink to="/chef/rapport" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <FileText />
          <span>Rapport</span>
        </NavLink>
      </nav>

      {showUrgence && <UrgenceModal onClose={() => setShowUrgence(false)} />}
    </div>
  )
}
