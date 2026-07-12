import { useWorksite } from '@/hooks/useWorksite'
import { OPERATION_LABELS, type OperationType, type OperationStatus } from '@/types'
import { CheckCircle, Circle, Loader, ChevronRight, Camera, AlertTriangle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

const STATUT_CONFIG: Record<OperationStatus, { icone: React.ReactNode; couleur: string; bg: string; label: string }> = {
  terminee: {
    icone:   <CheckCircle size={20} />,
    couleur: '#16a34a',
    bg:      '#dcfce7',
    label:   'Terminée',
  },
  en_cours: {
    icone:   <Loader size={20} style={{ animation: 'spin 2s linear infinite' }} />,
    couleur: '#1e7aad',
    bg:      '#e8f4fc',
    label:   'En cours',
  },
  a_venir: {
    icone:   <Circle size={20} />,
    couleur: '#6b7f8f',
    bg:      '#f1f5f9',
    label:   'À venir',
  },
}

export default function OperatorChantierPage() {
  const { worksite, operations, loading, error } = useWorksite()
  const navigate = useNavigate()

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
        <p>Aucun chantier actif pour le moment.</p>
      </div>
    )
  }

  const opEnCours  = operations.find(o => o.status === 'en_cours')
  const nbFaites   = operations.filter(o => o.status === 'terminee').length
  const nbTotal    = operations.length

  return (
    <div>
      {/* Carte chantier */}
      <div className="card" style={{ marginBottom: '1.25rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <p style={{ margin: '0 0 0.15rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-ydem-dark)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Mon planning</p>
        <h1 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 0.2rem' }}>
          {worksite.name}
        </h1>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
          {worksite.client}
        </p>
        <p style={{ margin: '0.1rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
          {worksite.location}
        </p>

        {/* Progression — sans timing ni rythme */}
        <div style={{ marginTop: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ flex: 1, height: '8px', background: '#c8dff0', borderRadius: '999px', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${nbTotal > 0 ? Math.round((nbFaites / nbTotal) * 100) : 0}%`,
                background: 'var(--color-ydem)',
                borderRadius: '999px',
                transition: 'width 0.4s',
              }}
            />
          </div>
          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--color-ydem-dark)', whiteSpace: 'nowrap' }}>
            {nbFaites}/{nbTotal} étapes
          </span>
        </div>
      </div>

      {/* Opération en cours mise en avant */}
      {opEnCours && (
        <div
          className="card"
          style={{ marginBottom: '1.25rem', border: '2px solid var(--color-ydem)', background: 'var(--color-surface)' }}
        >
          <p style={{ margin: '0 0 0.3rem', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-ydem-dark)' }}>
            Étape en cours
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ color: 'var(--color-ydem)' }}>
              <Loader size={22} style={{ animation: 'spin 2s linear infinite' }} />
            </span>
            <p style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
              {opEnCours.custom_label ?? OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type}
            </p>
          </div>
          {opEnCours.planned_hours != null && (
            <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
              Durée prévue : {opEnCours.planned_hours}h
            </p>
          )}
        </div>
      )}

      {/* Liste des 6 étapes */}
      <h2 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Les {operations.length} étape{operations.length > 1 ? 's' : ''}
      </h2>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {operations.map((op, i) => {
          const cfg = STATUT_CONFIG[op.status]
          const estEnCours = op.status === 'en_cours'

          return (
            <div
              key={op.id}
              onClick={estEnCours ? () => navigate('/operateur/operation') : undefined}
              role={estEnCours ? 'button' : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem 0.9rem',
                background: 'var(--color-surface)',
                borderRadius: '0.75rem',
                border: `1.5px solid ${estEnCours ? 'var(--color-ydem)' : 'var(--color-bordure)'}`,
                opacity: op.status === 'a_venir' ? 0.5 : 1,
                cursor: estEnCours ? 'pointer' : 'default',
              }}
            >
              <div style={{ color: cfg.couleur, flexShrink: 0 }}>
                {cfg.icone}
              </div>

              <div style={{ flex: 1 }}>
                <span style={{ fontSize: '0.9rem', fontWeight: estEnCours ? 700 : 400 }}>
                  <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.35rem', fontSize: '0.78rem' }}>
                    {i + 1}.
                  </span>
                  {op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type}
                  {op.reopened && (
                    <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: 'var(--color-alerte-orange)', fontWeight: 600 }}>
                      (reprise)
                    </span>
                  )}
                </span>
              </div>

              <span
                style={{
                  background: cfg.bg,
                  color: cfg.couleur,
                  borderRadius: '999px',
                  padding: '0.15rem 0.6rem',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  flexShrink: 0,
                }}
              >
                {cfg.label}
              </span>

              {estEnCours && (
                <ChevronRight size={16} color="var(--color-ydem)" style={{ flexShrink: 0 }} />
              )}
            </div>
          )
        })}
      </div>

      {/* Accès rapides */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '1.25rem' }}>
        <button onClick={() => navigate('/operateur/photos')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.9rem 1rem', background: 'var(--color-surface)', border: '1px solid var(--color-bordure)', borderRadius: '0.75rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-texte)' }}>
          <Camera size={18} color="var(--color-ydem)" /> Photos
        </button>
        <button onClick={() => navigate('/operateur/signaler')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.9rem 1rem', background: 'var(--color-surface)', border: '1px solid var(--color-bordure)', borderRadius: '0.75rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-texte)' }}>
          <AlertTriangle size={18} color="#ea580c" /> Signaler
        </button>
      </div>

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
