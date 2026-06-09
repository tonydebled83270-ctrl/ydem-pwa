import { useAuth } from '@/contexts/AuthContext'

/* Données de démo — À SUPPRIMER EN PRODUCTION */
const DEMO_CHANTIERS = [
  {
    id: '1',
    name: 'Navire Mistral — Coque',
    client: 'Armement Méditerranée',
    status: 'en_cours' as const,
    voyant: 'vert' as const,
    heures: { realisees: 42, prevues: 80 },
  },
  {
    id: '2',
    name: 'Citerne industrielle n°7',
    client: 'Raffinerie Sud PACA',
    status: 'en_cours' as const,
    voyant: 'orange' as const,
    heures: { realisees: 95, prevues: 80 },
  },
  {
    id: '3',
    name: 'Ballast B12 — Révision',
    client: 'Port de Marseille',
    status: 'preparation' as const,
    voyant: 'vert' as const,
    heures: { realisees: 0, prevues: 60 },
  },
]

const VOYANT_COLORS = {
  vert:   { bg: '#dcfce7', color: '#16a34a', label: '● OK' },
  orange: { bg: '#ffedd5', color: '#ea580c', label: '● +dépassement' },
  rouge:  { bg: '#fee2e2', color: '#dc2626', label: '● Alerte' },
}

const STATUS_LABELS = {
  preparation: 'Préparation',
  en_cours:    'En cours',
  termine:     'Terminé',
}

export default function VueEnsemblePage() {
  const { user, signOut } = useAuth()

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
        }}
      >
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Chantiers en cours</h1>
        <button className="btn btn-secondary" style={{ minHeight: '2.25rem', padding: '0.4rem 0.9rem', fontSize: '0.85rem' }} onClick={signOut}>
          Déconnexion
        </button>
      </div>

      {/* Note de démo */}
      <div
        style={{
          background: '#fef9c3',
          border: '1px solid #fde047',
          borderRadius: '0.5rem',
          padding: '0.5rem 0.75rem',
          fontSize: '0.8rem',
          color: '#713f12',
          marginBottom: '1rem',
        }}
      >
        ⚠️ Données de démonstration — connecté en tant que {user?.name} ({user?.role})
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {DEMO_CHANTIERS.map(c => {
          const v = VOYANT_COLORS[c.voyant]
          const pct = Math.round((c.heures.realisees / c.heures.prevues) * 100)
          return (
            <div key={c.id} className="card" style={{ cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{c.name}</p>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                    {c.client}
                  </p>
                </div>
                <span
                  style={{
                    background: v.bg,
                    color: v.color,
                    borderRadius: '999px',
                    padding: '0.2rem 0.6rem',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {v.label}
                </span>
              </div>

              <div style={{ marginTop: '0.75rem', display: 'flex', gap: '1rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                <span>{STATUS_LABELS[c.status]}</span>
                <span>
                  {c.heures.realisees}h / {c.heures.prevues}h prévues ({pct}%)
                </span>
              </div>

              {/* Barre de progression */}
              <div
                style={{
                  marginTop: '0.5rem',
                  height: '6px',
                  background: '#e5e7eb',
                  borderRadius: '999px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(pct, 100)}%`,
                    background: v.color,
                    borderRadius: '999px',
                    transition: 'width 0.3s',
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
