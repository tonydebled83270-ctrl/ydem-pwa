import { useState, useEffect } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { HardHat, CheckSquare, Users, FileText, Package, LogOut, AlertTriangle, MoreHorizontal, X, Bell, Container } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import BlocageModal from '@/components/BlocageModal'
import ViewSwitcher from '@/components/ViewSwitcher'
import OfflineBanner from '@/components/OfflineBanner'
import BlockageBanner from '@/components/BlockageBanner'
import logoYdem from '@/assets/logo-ydem.png'

export default function ChefLayout() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [pendingCount, setPendingCount] = useState(0)
  const [showBlocage,  setShowBlocage]  = useState(false)
  const [showPlus,     setShowPlus]     = useState(false)

  function goTo(path: string) { navigate(path); setShowPlus(false) }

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
            style={{ minHeight: '2.4rem', padding: '0.4rem 0.85rem', fontSize: '0.85rem', gap: '0.35rem', background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 700 }}
            onClick={() => setShowBlocage(true)}
          >
            <AlertTriangle size={16} />
            Blocage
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
      <BlockageBanner />

      {/* Contenu */}
      <main className="page-content">
        <Outlet />
      </main>

      {/* Barre du bas — 4 onglets + Plus */}
      <nav className="bottom-nav" aria-label="Navigation chef">
        <NavLink to="/chef/chantier" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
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
        <NavLink to="/chef/rapport" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <FileText />
          <span>Rapport</span>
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
          <div onClick={() => setShowPlus(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 150, background: 'rgba(0,0,0,0.35)' }} />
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
                { icon: <Package   size={20} />, label: 'Consommables',  path: '/chef/consommables'   },
                { icon: <Bell      size={20} />, label: 'Signalements',  path: '/chef/signalements'   },
                { icon: <Container size={20} />, label: 'Installation',  path: '/chef/installation'   },
              ].map(item => (
                <button key={item.path} onClick={() => goTo(item.path)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.65rem',
                    padding: '0.85rem 1rem', borderRadius: '0.75rem',
                    background: 'var(--color-fond)', border: '1.5px solid var(--color-bordure)',
                    cursor: 'pointer', textAlign: 'left',
                  }}>
                  <span style={{ color: 'var(--color-ydem-dark)', flexShrink: 0 }}>{item.icon}</span>
                  <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-texte)' }}>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {showBlocage && <BlocageModal onClose={() => setShowBlocage(false)} />}
    </div>
  )
}
