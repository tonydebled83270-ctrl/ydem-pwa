import { useState } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type Operation, type OperationStatus } from '@/types'
import { CheckCircle, Circle, Loader, Play, CheckSquare, RotateCcw } from 'lucide-react'
import PinModal from '@/components/PinModal'

const STATUT_CONFIG: Record<OperationStatus, { label: string; couleur: string; bg: string }> = {
  a_venir:  { label: 'À venir',  couleur: '#6b7f8f', bg: '#f1f5f9' },
  en_cours: { label: 'En cours', couleur: '#1e7aad', bg: '#e8f4fc' },
  terminee: { label: 'Terminée', couleur: '#16a34a', bg: '#dcfce7' },
}

type Action = 'demarrer' | 'valider' | 'rouvrir'

export default function ChefChantierPage() {
  const { worksite, operations, loading, error, refresh } = useWorksite()
  const { user } = useAuth()

  const [action, setAction] = useState<Action | null>(null)
  const [opCible, setOpCible] = useState<Operation | null>(null)
  const [pinErreur, setPinErreur] = useState<string | null>(null)
  const [pinLoading, setPinLoading] = useState(false)

  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null
  const aUneEnCours = opEnCours !== null
  const prochaineDemarrable = !aUneEnCours
    ? operations.find(o => o.status === 'a_venir') ?? null
    : null

  function ouvrirAction(op: Operation, a: Action) {
    setOpCible(op)
    setAction(a)
    setPinErreur(null)
  }

  function fermerModal() {
    setAction(null)
    setOpCible(null)
    setPinErreur(null)
  }

  async function confirmerAction(pin: string) {
    if (!opCible || !user) return
    setPinLoading(true)
    setPinErreur(null)

    if (pin !== user.pin) {
      setPinErreur('PIN incorrect. Réessaie.')
      setPinLoading(false)
      return
    }

    if (action === 'demarrer') {
      const { error: err } = await supabase
        .from('operations')
        .update({ status: 'en_cours', started_at: new Date().toISOString() })
        .eq('id', opCible.id)

      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
    }

    if (action === 'valider') {
      /* 1. Marque l'opération en cours comme terminée */
      const { error: err } = await supabase
        .from('operations')
        .update({
          status: 'terminee',
          validated_at: new Date().toISOString(),
          validated_by: user.id,
        })
        .eq('id', opCible.id)

      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }

      /* 2. Démarre automatiquement la suivante */
      const suivante = operations.find(o => o.order === opCible.order + 1)
      if (suivante && suivante.status === 'a_venir') {
        await supabase
          .from('operations')
          .update({ status: 'en_cours', started_at: new Date().toISOString() })
          .eq('id', suivante.id)
      }
    }

    if (action === 'rouvrir') {
      /* 1. Remet l'opération cible en cours, marquée reopened */
      const { error: err } = await supabase
        .from('operations')
        .update({ status: 'en_cours', reopened: true, validated_at: null, validated_by: null })
        .eq('id', opCible.id)

      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }

      /* 2. Repasse l'opération en cours actuelle à "à venir" si elle existe */
      if (opEnCours) {
        await supabase
          .from('operations')
          .update({ status: 'a_venir', started_at: null })
          .eq('id', opEnCours.id)
      }
    }

    setPinLoading(false)
    fermerModal()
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

  return (
    <div>
      {/* En-tête chantier */}
      <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <h1 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.2rem' }}>{worksite.name}</h1>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
          {worksite.client} · {worksite.location}
        </p>
        <div style={{ marginTop: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
            <span style={{ color: 'var(--color-texte-doux)' }}>{nbTerminees}/{operations.length} opérations</span>
            <span style={{ fontWeight: 700, color: 'var(--color-ydem-dark)' }}>{progression}%</span>
          </div>
          <div style={{ height: '8px', background: '#c8dff0', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progression}%`, background: 'var(--color-ydem)', borderRadius: '999px', transition: 'width 0.4s' }} />
          </div>
        </div>
      </div>

      {/* ── Zone d'action principale ── */}
      {opEnCours && (
        <div className="card" style={{ marginBottom: '1rem', border: '2px solid var(--color-ydem)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Loader size={18} color="var(--color-ydem)" style={{ animation: 'spin 2s linear infinite', flexShrink: 0 }} />
            <span style={{ fontWeight: 700, fontSize: '1rem' }}>{OPERATION_LABELS[opEnCours.type]}</span>
            <span style={{ background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', borderRadius: '999px', padding: '0.1rem 0.6rem', fontSize: '0.72rem', fontWeight: 700 }}>
              En cours
            </span>
          </div>
          {opEnCours.planned_hours != null && (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
              Prévu : {opEnCours.planned_hours}h
            </p>
          )}
          <button
            className="btn btn-primary btn-lg btn-full"
            onClick={() => ouvrirAction(opEnCours, 'valider')}
          >
            <CheckSquare size={20} />
            Valider cette opération
          </button>
        </div>
      )}

      {/* Pas d'opération en cours → inviter à démarrer la prochaine */}
      {!aUneEnCours && prochaineDemarrable && (
        <div className="card" style={{ marginBottom: '1rem', border: '2px solid #fde047', background: '#fef9c3' }}>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: '#713f12', fontWeight: 600 }}>
            Aucune opération en cours
          </p>
          <button
            className="btn btn-primary btn-lg btn-full"
            onClick={() => ouvrirAction(prochaineDemarrable, 'demarrer')}
          >
            <Play size={20} />
            Démarrer — {OPERATION_LABELS[prochaineDemarrable.type]}
          </button>
        </div>
      )}

      {/* Toutes les opérations terminées */}
      {!aUneEnCours && !prochaineDemarrable && operations.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem', background: '#dcfce7', border: '2px solid #16a34a', textAlign: 'center', padding: '1.5rem' }}>
          <CheckCircle size={32} color="#16a34a" style={{ margin: '0 auto 0.5rem' }} />
          <p style={{ margin: 0, fontWeight: 700, color: '#14532d' }}>Toutes les opérations sont terminées !</p>
        </div>
      )}

      {/* Liste récapitulative des 6 opérations */}
      <h2 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Récapitulatif
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {operations.map((op, i) => {
          const cfg = STATUT_CONFIG[op.status]
          return (
            <div
              key={op.id}
              style={{
                padding: '0.65rem 0.9rem',
                background: 'var(--color-surface)',
                borderRadius: '0.75rem',
                border: `1px solid ${op.status === 'en_cours' ? 'var(--color-ydem)' : 'var(--color-bordure)'}`,
                opacity: op.status === 'a_venir' ? 0.55 : 1,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ color: cfg.couleur, flexShrink: 0 }}>
                  {op.status === 'terminee'
                    ? <CheckCircle size={18} />
                    : op.status === 'en_cours'
                    ? <Loader size={18} style={{ animation: 'spin 2s linear infinite' }} />
                    : <Circle size={18} />}
                </div>
                <span style={{ fontSize: '0.85rem', flex: 1 }}>
                  <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.35rem' }}>{i + 1}.</span>
                  {OPERATION_LABELS[op.type]}
                  {op.reopened && (
                    <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: 'var(--color-alerte-orange)', fontWeight: 600 }}>
                      (réouverture)
                    </span>
                  )}
                </span>
                <span style={{ background: cfg.bg, color: cfg.couleur, borderRadius: '999px', padding: '0.1rem 0.55rem', fontSize: '0.7rem', fontWeight: 700 }}>
                  {cfg.label}
                </span>
              </div>

              {/* Bouton Rouvrir sur les opérations terminées */}
              {op.status === 'terminee' && (
                <button
                  onClick={() => ouvrirAction(op, 'rouvrir')}
                  style={{
                    marginTop: '0.5rem',
                    background: 'none',
                    border: '1px solid var(--color-bordure)',
                    borderRadius: '0.5rem',
                    padding: '0.3rem 0.7rem',
                    fontSize: '0.78rem',
                    color: 'var(--color-texte-doux)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                  }}
                >
                  <RotateCcw size={13} />
                  Rouvrir cette opération
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* Modal PIN */}
      {action && opCible && (
        <PinModal
          titre={
            action === 'valider' ? `Valider — ${OPERATION_LABELS[opCible.type]}`
            : action === 'rouvrir' ? `Rouvrir — ${OPERATION_LABELS[opCible.type]}`
            : `Démarrer — ${OPERATION_LABELS[opCible.type]}`
          }
          description={
            action === 'valider'
              ? 'Saisis ton PIN chef pour valider cette opération. La suivante démarrera automatiquement.'
              : action === 'rouvrir'
              ? 'Saisis ton PIN chef pour rouvrir cette opération. Elle repassera en cours.'
              : 'Saisis ton PIN chef pour confirmer le démarrage.'
          }
          onConfirm={confirmerAction}
          onCancel={fermerModal}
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
