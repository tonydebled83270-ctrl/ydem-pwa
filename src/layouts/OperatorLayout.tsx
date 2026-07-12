import { useState, useEffect, useRef } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { Wrench, Camera, AlertTriangle, LogOut, ChevronsUpDown, MapPin, Check, BarChart2 } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import type { Worksite } from '@/types'
import UrgenceModal from '@/components/UrgenceModal'
import OfflineBanner from '@/components/OfflineBanner'
import DemoBanner from '@/components/DemoBanner'
import logoYdem from '@/assets/logo-ydem.png'

export default function OperatorLayout() {
  const { user, signOut } = useAuth()
  const [showBlocage,   setShowBlocage]   = useState(false)
  const [currentWs,     setCurrentWs]     = useState<Worksite | null>(null)
  const [allWorksites,  setAllWorksites]  = useState<Worksite[]>([])
  const [showSwitcher,  setShowSwitcher]  = useState(false)
  const [switching,     setSwitching]     = useState(false)
  const [outletKey,     setOutletKey]     = useState(0)
  const dropdownRef = useRef<HTMLDivElement>(null)

  /* Chargement initial */
  useEffect(() => {
    loadWorksites()
  }, [user?.id])

  async function loadWorksites() {
    if (!user?.id) return
    const { data: profile } = await supabase
      .from('users')
      .select('current_worksite_id')
      .eq('id', user.id)
      .maybeSingle()

    const { data: wsList } = await supabase
      .from('worksites')
      .select('id,name,client,status,created_at')
      .neq('status', 'termine')
      .order('created_at', { ascending: false })
      .limit(50)
    const list = (wsList ?? []) as Worksite[]
    setAllWorksites(list)

    const activeId = profile?.current_worksite_id
    if (activeId) {
      const found = list.find(w => w.id === activeId)
      setCurrentWs(found ?? list[0] ?? null)
    } else {
      setCurrentWs(list[0] ?? null)
    }
  }

  async function switchWorksite(ws: Worksite) {
    if (!user?.id || switching) return
    setSwitching(true)
    await supabase.from('users').update({ current_worksite_id: ws.id }).eq('id', user.id)
    setCurrentWs(ws)
    setShowSwitcher(false)
    setSwitching(false)
    setOutletKey(k => k + 1)
  }

  /* Fermer le dropdown si clic en dehors */
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowSwitcher(false)
      }
    }
    if (showSwitcher) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showSwitcher])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>
      {/* En-tête */}
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <img src={logoYdem} alt="Ydem" style={{ height: '36px', objectFit: 'contain' }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, justifyContent: 'center' }}>
          {/* Chantier actif + switcher */}
          {allWorksites.length > 0 && (
            <div ref={dropdownRef} style={{ position: 'relative' }}>
              <button
                onClick={() => allWorksites.length > 1 && setShowSwitcher(v => !v)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.3rem',
                  background: 'var(--color-ydem-light)', border: '1.5px solid var(--color-ydem)',
                  borderRadius: '0.55rem', padding: '0.28rem 0.6rem',
                  cursor: allWorksites.length > 1 ? 'pointer' : 'default',
                  maxWidth: '200px',
                }}
              >
                <MapPin size={13} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-ydem-dark)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {(currentWs?.name ?? '').length > 24 ? '…' + (currentWs?.name ?? '').slice(-21) : (currentWs?.name ?? '—')}
                </span>
                {allWorksites.length > 1 && (
                  <ChevronsUpDown size={13} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
                )}
              </button>

              {/* Dropdown */}
              {showSwitcher && (
                <div style={{
                  position: 'absolute', top: 'calc(100% + 6px)', left: '50%', transform: 'translateX(-50%)',
                  background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
                  borderRadius: '0.75rem', boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                  zIndex: 200, minWidth: '220px', overflow: 'hidden',
                }}>
                  <p style={{ margin: 0, padding: '0.6rem 0.9rem 0.4rem', fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Changer de chantier
                  </p>
                  {allWorksites.map(ws => (
                    <button key={ws.id}
                      onClick={() => switchWorksite(ws)}
                      disabled={switching}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '0.6rem',
                        width: '100%', padding: '0.65rem 0.9rem', background: ws.id === currentWs?.id ? 'var(--color-ydem-light)' : 'none',
                        border: 'none', borderTop: '1px solid var(--color-bordure)', cursor: 'pointer', textAlign: 'left',
                      }}
                    >
                      {ws.id === currentWs?.id
                        ? <Check size={15} color="var(--color-ydem)" style={{ flexShrink: 0 }} />
                        : <span style={{ width: 15, flexShrink: 0 }} />
                      }
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: ws.id === currentWs?.id ? 700 : 500, color: 'var(--color-texte)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ws.name}
                        </p>
                        {ws.client && (
                          <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {ws.client}
                          </p>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            style={{ minHeight: '48px', minWidth: '48px', padding: '0.3rem 0.7rem', fontSize: '0.82rem', gap: '0.3rem', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 700 }}
            onClick={() => setShowBlocage(true)}
          >
            <AlertTriangle size={14} />
            Urgence
          </button>
          <div style={{ width: '1px', height: '28px', background: 'var(--color-bordure)' }} />
          <button onClick={signOut}
            style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.5rem', cursor: 'pointer', padding: '0.3rem 0.6rem', color: 'var(--color-texte-doux)', minHeight: '44px', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', fontWeight: 600 }}>
            <LogOut size={15} />
            Quitter
          </button>
        </div>
      </header>

      <DemoBanner />
      <OfflineBanner />

      {/* Contenu de la page active — outletKey force le re-mount quand le chantier change */}
      <main className="page-content">
        <Outlet key={outletKey} />
      </main>

      {/* Barre de navigation du bas — 4 onglets */}
      <nav className="bottom-nav" aria-label="Navigation opérateur">
        <NavLink to="/operateur/operation" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Wrench />
          <span>Ma journée</span>
        </NavLink>
        <NavLink to="/operateur/photos" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Camera />
          <span>Photos</span>
        </NavLink>
        <NavLink to="/operateur/chantier" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <BarChart2 />
          <span>Planning</span>
        </NavLink>
        <NavLink to="/operateur/signaler" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <AlertTriangle />
          <span>Contacter</span>
        </NavLink>
      </nav>

      {showBlocage && <UrgenceModal onClose={() => setShowBlocage(false)} />}
    </div>
  )
}
