import { useState } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type Operation, type OperationStatus } from '@/types'
import { CheckCircle, Circle, Loader, Play, ChevronRight } from 'lucide-react'
import PinModal from '@/components/PinModal'

const STATUT_CONFIG: Record<OperationStatus, { label: string; couleur: string; bg: string }> = {
  a_venir:  { label: 'À venir',  couleur: '#6b7f8f', bg: '#f1f5f9' },
  en_cours: { label: 'En cours', couleur: '#1e7aad', bg: '#e8f4fc' },
  terminee: { label: 'Terminée', couleur: '#16a34a', bg: '#dcfce7' },
}

export default function ChefChantierPage() {
  const { worksite, operations, loading, error, refresh } = useWorksite()
  const { user } = useAuth()

  /* Opération sélectionnée pour démarrage */
  const [opADemarrer, setOpADemarrer] = useState<Operation | null>(null)
  const [pinErreur, setPinErreur] = useState<string | null>(null)
  const [pinLoading, setPinLoading] = useState(false)

  /* L'opération démarrable est la première "à_venir" quand il n'y a pas d'"en_cours" */
  const aUneEnCours = operations.some(o => o.status === 'en_cours')
  const prochaineDemarrable = !aUneEnCours
    ? operations.find(o => o.status === 'a_venir') ?? null
    : null

  async function confirmerDemarrage(pin: string) {
    if (!opADemarrer || !user) return
    setPinLoading(true)
    setPinErreur(null)

    if (pin !== user.pin) {
      setPinErreur('PIN incorrect. Réessaie.')
      setPinLoading(false)
      return
    }

    const { error: err } = await supabase
      .from('operations')
      .update({ status: 'en_cours', started_at: new Date().toISOString() })
      .eq('id', opADemarrer.id)

    setPinLoading(false)

    if (err) {
      setPinErreur('Erreur lors du démarrage. Réessaie.')
      return
    }

    setOpADemarrer(null)
    refresh()
  }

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

        <div style={{ marginTop: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
            <span style={{ color: 'var(--color-texte-doux)' }}>{nbTerminees}/{operations.length} opérations</span>
            <span style={{ fontWeight: 700, color: 'var(--color-ydem-dark)' }}>{progression}%</span>
          </div>
          <div style={{ height: '8px', background: '#c8dff0', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progression}%`, background: 'var(--color-ydem)', borderRadius: '999px', transition: 'width 0.4s ease' }} />
          </div>
        </div>

        {opEnCours && (
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.85rem' }}>
            <span style={{ fontWeight: 600 }}>En cours :</span> {OPERATION_LABELS[opEnCours.type]}
          </p>
        )}
      </div>

      {/* Bannière si aucune opération en cours et la suivante peut démarrer */}
      {!aUneEnCours && prochaineDemarrable && (
        <div
          style={{
            background: '#fef9c3', border: '1px solid #fde047',
            borderRadius: '0.75rem', padding: '0.75rem 1rem',
            fontSize: '0.85rem', color: '#713f12', marginBottom: '0.75rem',
          }}
        >
          Aucune opération en cours. Démarre <strong>{OPERATION_LABELS[prochaineDemarrable.type]}</strong> pour continuer.
        </div>
      )}

      {/* Liste des opérations */}
      <h2 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Opérations
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {operations.map((op, i) => {
          const cfg = STATUT_CONFIG[op.status]
          const peutDemarrer = prochaineDemarrable?.id === op.id

          return (
            <div
              key={op.id}
              className="card"
              style={{
                borderLeft: `4px solid ${cfg.couleur}`,
                opacity: op.status === 'a_venir' && !peutDemarrer ? 0.5 : 1,
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                padding: '0.9rem 1rem',
                cursor: peutDemarrer ? 'pointer' : 'default',
              }}
              onClick={() => peutDemarrer && setOpADemarrer(op)}
            >
              <div style={{ flexShrink: 0, color: cfg.couleur }}>
                {op.status === 'terminee'
                  ? <CheckCircle size={22} />
                  : op.status === 'en_cours'
                  ? <Loader size={22} style={{ animation: 'spin 2s linear infinite' }} />
                  : peutDemarrer
                  ? <Play size={22} />
                  : <Circle size={22} />
                }
              </div>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>{i + 1}.</span>
                  <span style={{ fontWeight: 600, fontSize: '0.95rem' }}>{OPERATION_LABELS[op.type]}</span>
                  <span style={{ background: cfg.bg, color: cfg.couleur, borderRadius: '999px', padding: '0.1rem 0.6rem', fontSize: '0.72rem', fontWeight: 700 }}>
                    {cfg.label}
                  </span>
                </div>
                {op.planned_hours != null && (
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
                    Prévu : {op.planned_hours}h
                  </p>
                )}
                {peutDemarrer && (
                  <p style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: 'var(--color-ydem-dark)', fontWeight: 600 }}>
                    Appuie pour démarrer →
                  </p>
                )}
              </div>

              <ChevronRight size={18} color={peutDemarrer ? 'var(--color-ydem)' : 'var(--color-texte-doux)'} style={{ flexShrink: 0 }} />
            </div>
          )
        })}
      </div>

      {/* Modal PIN pour démarrer */}
      {opADemarrer && (
        <PinModal
          titre={`Démarrer — ${OPERATION_LABELS[opADemarrer.type]}`}
          description="Saisis ton PIN chef pour confirmer le démarrage."
          onConfirm={confirmerDemarrage}
          onCancel={() => { setOpADemarrer(null); setPinErreur(null) }}
          erreur={pinErreur}
          loading={pinLoading}
        />
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  )
}
