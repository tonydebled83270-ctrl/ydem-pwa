import { useState, useEffect, useRef } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  HardHat, CheckSquare, Users, Wrench,
  LogOut, AlertTriangle, MapPin, ChevronsUpDown, Check,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import UrgenceModal from '@/components/UrgenceModal'
import OfflineBanner from '@/components/OfflineBanner'
import BlockageBanner from '@/components/BlockageBanner'
import DemoBanner from '@/components/DemoBanner'
import logoYdem from '@/assets/logo-ydem.png'

export default function ChefLayout() {
  const { user, signOut } = useAuth()

  /* Badge signalements */
  const [pendingCount, setPendingCount] = useState(0)
  const [showBlocage,  setShowBlocage]  = useState(false)

  /* Sélecteur de chantier */
  const [currentWsId,    setCurrentWsId]    = useState<string | null>(null)
  const [wsName,         setWsName]         = useState('')
  const [allWs,          setAllWs]          = useState<{ id: string; name: string }[]>([])
  const [showWsSwitcher, setShowWsSwitcher] = useState(false)
  const [switching,      setSwitching]      = useState(false)
  const [outletKey,      setOutletKey]      = useState(0)
  const wsRef = useRef<HTMLDivElement>(null)

  /* Compteur signalements non traités — chantier courant uniquement */
  useEffect(() => {
    if (!currentWsId) { setPendingCount(0); return }
    async function loadCount() {
      const { count } = await supabase
        .from('requests')
        .select('id', { count: 'exact', head: true })
        .eq('handled', false)
        .eq('worksite_id', currentWsId)
      setPendingCount(count ?? 0)
    }
    loadCount()
    const timer = setInterval(loadCount, 30_000)
    return () => clearInterval(timer)
  }, [currentWsId])

  /* Chantier courant */
  useEffect(() => {
    if (!user?.id) return
    async function loadWs() {
      const { data: profile } = await supabase.from('users').select('current_worksite_id').eq('id', user!.id).maybeSingle()
      const { data: wsList }  = await supabase.from('worksites').select('id, name').neq('status', 'termine').order('created_at', { ascending: false })
      const list = (wsList ?? []) as { id: string; name: string }[]
      setAllWs(list)
      const wsId = profile?.current_worksite_id ?? list[0]?.id ?? null
      setCurrentWsId(wsId)
      setWsName(list.find(w => w.id === wsId)?.name ?? '')
    }
    loadWs()
  }, [user?.id])

  /* Fermer dropdown si clic en dehors */
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (wsRef.current && !wsRef.current.contains(e.target as Node)) setShowWsSwitcher(false)
    }
    if (showWsSwitcher) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showWsSwitcher])

  async function switchWs(ws: { id: string; name: string }) {
    if (!user?.id || switching) return
    setSwitching(true)
    await supabase.from('users').update({ current_worksite_id: ws.id }).eq('id', user.id)
    setCurrentWsId(ws.id)
    setWsName(ws.name)
    setShowWsSwitcher(false)
    setSwitching(false)
    setOutletKey(k => k + 1)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh' }}>

      {/* En-tête */}
      <header className="page-header" style={{ padding: '0.5rem 1rem', minHeight: '56px' }}>

        {/* Gauche : logo + badge Chef */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <img src={logoYdem} alt="Ydem" style={{ height: '38px', objectFit: 'contain' }} />
          <span style={{ fontSize: '0.75rem', background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', padding: '0.2rem 0.6rem', borderRadius: '999px', fontWeight: 700 }}>
            Chef
          </span>
        </div>

        {/* Centre : sélecteur de chantier */}
        {wsName && (
          <div ref={wsRef} style={{ position: 'relative' }}>
            <button
              onClick={() => allWs.length > 1 && setShowWsSwitcher(v => !v)}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.3rem',
                background: 'var(--color-ydem-light)', border: '1.5px solid var(--color-ydem)',
                borderRadius: '0.55rem', padding: '0.28rem 0.6rem',
                cursor: allWs.length > 1 ? 'pointer' : 'default', maxWidth: '180px',
              }}
            >
              <MapPin size={13} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-ydem-dark)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'rtl', unicodeBidi: 'plaintext' }}>
                {wsName.length > 24 ? '…' + wsName.slice(-21) : wsName}
              </span>
              {allWs.length > 1 && <ChevronsUpDown size={13} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />}
            </button>

            {showWsSwitcher && (
              <div style={{
                position: 'absolute', top: 'calc(100% + 6px)', left: '50%', transform: 'translateX(-50%)',
                background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
                borderRadius: '0.75rem', boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                zIndex: 200, minWidth: '220px', overflow: 'hidden',
              }}>
                <p style={{ margin: 0, padding: '0.6rem 0.9rem 0.4rem', fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Changer de chantier
                </p>
                {allWs.map(ws => (
                  <button key={ws.id} onClick={() => switchWs(ws)} disabled={switching}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.6rem', width: '100%',
                      padding: '0.65rem 0.9rem', background: ws.id === currentWsId ? 'var(--color-ydem-light)' : 'none',
                      border: 'none', borderTop: '1px solid var(--color-bordure)', cursor: 'pointer', textAlign: 'left',
                    }}
                  >
                    {ws.id === currentWsId
                      ? <Check size={15} color="var(--color-ydem)" style={{ flexShrink: 0 }} />
                      : <span style={{ width: 15, flexShrink: 0 }} />
                    }
                    <span style={{ fontSize: '0.85rem', fontWeight: ws.id === currentWsId ? 700 : 500, color: 'var(--color-texte)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {ws.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Droite : actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            style={{ minHeight: '48px', minWidth: '48px', padding: '0.4rem 0.85rem', fontSize: '0.85rem', gap: '0.35rem', background: '#dc2626', color: '#fff', border: 'none', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', cursor: 'pointer', fontWeight: 700 }}
            onClick={() => setShowBlocage(true)}
          >
            <AlertTriangle size={16} />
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
      <BlockageBanner />

      <main className="page-content">
        <Outlet key={outletKey} />
      </main>

      {/* Barre du bas — 4 onglets */}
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
          <span>Fin d'étape</span>
        </NavLink>
        <NavLink to="/chef/equipe" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Users />
          <span>Équipe</span>
        </NavLink>
        <NavLink to="/chef/installation" className={({ isActive }) => `bottom-nav-item${isActive ? ' active' : ''}`}>
          <Wrench />
          <span>Matériel</span>
        </NavLink>
      </nav>

      {showBlocage && <UrgenceModal onClose={() => setShowBlocage(false)} />}
    </div>
  )
}
