import { useWorksite } from '@/hooks/useWorksite'
import { OPERATION_LABELS, type Operation, type OperationStatus } from '@/types'
import { CheckCircle, Circle, ChevronRight, Loader } from 'lucide-react'

/* Couleurs et libellés selon le statut */
const STATUT_CONFIG: Record<OperationStatus, { label: string; couleur: string; bg: string }> = {
  a_venir:  { label: 'À venir',   couleur: '#6b7f8f', bg: '#f1f5f9' },
  en_cours: { label: 'En cours',  couleur: '#1e7aad', bg: '#e8f4fc' },
  terminee: { label: 'Terminée',  couleur: '#16a34a', bg: '#dcfce7' },
}

function OperationCard({ op, numero }: { op: Operation; numero: number }) {
  const cfg = STATUT_CONFIG[op.status]

  return (
    <div
      className="card"
      style={{
        borderLeft: `4px solid ${cfg.couleur}`,
        opacity: op.status === 'a_venir' ? 0.65 : 1,
        display: 'flex',
        alignItems: 'center',
        gap: '0.75rem',
        padding: '0.9rem 1rem',
      }}
    >
      {/* Icône statut */}
      <div style={{ flexShrink: 0, color: cfg.couleur }}>
        {op.status === 'terminee'
          ? <CheckCircle size={22} />
          : op.status === 'en_cours'
          ? <Loader size={22} />
          : <Circle size={22} />
        }
      </div>

      {/* Contenu */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
            {numero}.
          </span>
          <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>
            {OPERATION_LABELS[op.type]}
          </span>
          <span
            style={{
              background: cfg.bg,
              color: cfg.couleur,
              borderRadius: '999px',
              padding: '0.1rem 0.6rem',
              fontSize: '0.72rem',
              fontWeight: 700,
            }}
          >
            {cfg.label}
          </span>
        </div>
        {op.planned_hours != null && (
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
            Prévu : {op.planned_hours}h
          </p>
        )}
      </div>

      <ChevronRight size={18} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
    </div>
  )
}

export default function ChefChantierPage() {
  const { worksite, operations, loading, error } = useWorksite()

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
        <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    )
  }

  if (error || !worksite) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
        <p>{error ?? 'Aucun chantier actif.'}</p>
      </div>
    )
  }

  const nbTerminees = operations.filter(o => o.status === 'terminee').length
  const progression = operations.length > 0 ? Math.round((nbTerminees / operations.length) * 100) : 0
  const opEnCours = operations.find(o => o.status === 'en_cours')

  return (
    <div>
      {/* En-tête du chantier */}
      <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <h1 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.25rem' }}>
          {worksite.name}
        </h1>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
          {worksite.client} · {worksite.location}
        </p>

        {/* Barre de progression */}
        <div style={{ marginTop: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
            <span style={{ color: 'var(--color-texte-doux)' }}>
              {nbTerminees}/{operations.length} opérations
            </span>
            <span style={{ fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
              {progression}%
            </span>
          </div>
          <div style={{ height: '8px', background: '#c8dff0', borderRadius: '999px', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${progression}%`,
                background: 'var(--color-ydem)',
                borderRadius: '999px',
                transition: 'width 0.4s ease',
              }}
            />
          </div>
        </div>

        {/* Opération en cours */}
        {opEnCours && (
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.85rem' }}>
            <span style={{ fontWeight: 600 }}>En cours :</span>{' '}
            {OPERATION_LABELS[opEnCours.type]}
          </p>
        )}
      </div>

      {/* Liste des 6 opérations */}
      <h2 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Opérations
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {operations.map((op, i) => (
          <OperationCard key={op.id} op={op} numero={i + 1} />
        ))}
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
