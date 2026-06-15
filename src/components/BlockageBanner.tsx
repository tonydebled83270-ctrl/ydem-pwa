import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { AlertTriangle, ChevronRight } from 'lucide-react'
import { BLOCAGE_LABELS, type BlocageType } from '@/types'

interface BlocageInfo {
  started_at: string
  type: string
  description: string | null
}

export default function BlockageBanner() {
  const navigate = useNavigate()
  const [blocage, setBlocage] = useState<BlocageInfo | null>(null)

  async function check() {
    const { data } = await supabase
      .from('blocages')
      .select('started_at, type, description')
      .is('resolved_at', null)
      .order('started_at', { ascending: false })
      .limit(1)
    setBlocage(data?.[0] ?? null)
  }

  useEffect(() => {
    check()
    const t = setInterval(check, 30_000)
    return () => clearInterval(t)
  }, [])

  if (!blocage) return null

  const heure     = new Date(blocage.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const typeLabel = BLOCAGE_LABELS[blocage.type as BlocageType] ?? 'Blocage chantier'

  return (
    <>
      <button
        onClick={() => navigate('/chef/signalements')}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          background: '#dc2626',
          color: '#fff',
          border: 'none',
          borderBottom: '3px solid #991b1b',
          padding: '0.85rem 1rem',
          cursor: 'pointer',
          textAlign: 'left',
          animation: 'blocage-pulse 1.8s ease-in-out infinite',
        }}
      >
        <AlertTriangle
          size={26}
          style={{ flexShrink: 0, animation: 'blocage-shake 1.8s ease-in-out infinite' }}
        />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 800, letterSpacing: '0.01em', marginBottom: '0.1rem' }}>
            ⛔ CHANTIER BLOQUÉ
          </div>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, opacity: 0.92 }}>
            {typeLabel} · depuis {heure}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.78rem', fontWeight: 700, opacity: 0.9, flexShrink: 0 }}>
          Voir <ChevronRight size={16} />
        </div>
      </button>

      <style>{`
        @keyframes blocage-pulse {
          0%, 100% { background: #dc2626; }
          50%       { background: #b91c1c; }
        }
        @keyframes blocage-shake {
          0%, 100% { transform: rotate(0deg); }
          20%       { transform: rotate(-12deg); }
          40%       { transform: rotate(12deg); }
          60%       { transform: rotate(-8deg); }
          80%       { transform: rotate(8deg); }
        }
      `}</style>
    </>
  )
}
