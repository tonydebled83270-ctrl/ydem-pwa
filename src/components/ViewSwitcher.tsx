import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { ChevronDown, LayoutDashboard, HardHat, Wrench } from 'lucide-react'

type ViewMode = 'direction' | 'chef' | 'operateur'

const VIEWS: { id: ViewMode; label: string; path: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'direction', label: 'Direction',  path: '/direction/vue-ensemble',  Icon: LayoutDashboard },
  { id: 'chef',      label: 'Chef',       path: '/chef/chantier',           Icon: HardHat },
  { id: 'operateur', label: 'Opérateur',  path: '/operateur/operation',     Icon: Wrench },
]

export default function ViewSwitcher({ current }: { current: ViewMode }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  /* Ferme en cliquant en dehors */
  useEffect(() => {
    if (!open) return
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  if (user?.role !== 'admin') return null

  const currentView = VIEWS.find(v => v.id === current)!

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          display: 'flex', alignItems: 'center', gap: '0.35rem',
          background: 'var(--color-fond)', border: '1.5px solid var(--color-bordure)',
          borderRadius: '0.55rem', padding: '0.3rem 0.65rem',
          fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer',
          color: 'var(--color-texte)', whiteSpace: 'nowrap',
        }}
        aria-label="Changer de vue"
      >
        <currentView.Icon size={14} />
        {currentView.label}
        <ChevronDown size={13} style={{ opacity: 0.6, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 6px)', right: 0,
          background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
          borderRadius: '0.75rem', boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
          overflow: 'hidden', minWidth: '160px', zIndex: 100,
        }}>
          {VIEWS.filter(v => v.id !== current).map(v => (
            <button
              key={v.id}
              onClick={() => { setOpen(false); navigate(v.path) }}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.6rem',
                width: '100%', padding: '0.75rem 1rem',
                background: 'none', border: 'none', cursor: 'pointer',
                fontSize: '0.88rem', fontWeight: 500, color: 'var(--color-texte)',
                textAlign: 'left',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--color-fond)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              <v.Icon size={16} color="var(--color-texte-doux)" />
              Vue {v.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
