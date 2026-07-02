import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'

type Niveau = 'urgence' | 'action' | 'ok'

const STYLE: Record<Niveau, { bg: string; border: string; color: string; dot: string }> = {
  urgence: { bg: '#fef2f2', border: '#fca5a5', color: '#7f1d1d', dot: '#dc2626' },
  action:  { bg: '#fff7ed', border: '#fed7aa', color: '#7c2d12', dot: '#ea580c' },
  ok:      { bg: '#f0fdf4', border: '#86efac', color: '#14532d', dot: '#16a34a' },
}

interface Props {
  niveau: Niveau
  titre: string
  detail?: string
  btnLabel?: string
  onAction?: () => void
  icone?: ReactNode
}

export default function ActionAttendue({ niveau, titre, detail, btnLabel, onAction, icone }: Props) {
  const s = STYLE[niveau]
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '0.85rem',
      background: s.bg, border: `2px solid ${s.border}`,
      borderRadius: '0.85rem', padding: '0.9rem 1rem',
      marginBottom: '0.85rem',
    }}>
      {/* Indicateur couleur */}
      <div style={{ flexShrink: 0 }}>
        {icone ?? (
          <span style={{
            display: 'block', width: 12, height: 12, borderRadius: '50%',
            background: s.dot,
            boxShadow: niveau !== 'ok' ? `0 0 0 4px ${s.dot}33` : 'none',
          }} />
        )}
      </div>

      {/* Texte */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: s.color, lineHeight: 1.2 }}>{titre}</p>
        {detail && (
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: s.color, opacity: 0.8, lineHeight: 1.4 }}>{detail}</p>
        )}
      </div>

      {/* Bouton action */}
      {btnLabel && onAction && (
        <button onClick={onAction}
          style={{
            flexShrink: 0, display: 'flex', alignItems: 'center', gap: '0.3rem',
            background: s.dot, color: '#fff', border: 'none',
            borderRadius: '0.55rem', padding: '0.5rem 0.85rem',
            fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer',
            whiteSpace: 'nowrap', minHeight: '40px',
          }}
        >
          {btnLabel} <ArrowRight size={14} />
        </button>
      )}
    </div>
  )
}
