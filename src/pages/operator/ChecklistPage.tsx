import { useWorksite } from '@/hooks/useWorksite'
import { OPERATION_LABELS, type OperationType } from '@/types'
import { ClipboardList, Loader, CheckCircle } from 'lucide-react'
import ChecklistFinWidget from '@/components/ChecklistFinWidget'

export default function OperatorChecklistPage() {
  const { worksite, operations, loading } = useWorksite()

  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  if (!worksite) return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
      <p>Aucun chantier actif.</p>
    </div>
  )

  if (!opEnCours) return (
    <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.5rem', color: 'var(--color-texte-doux)' }}>
      <CheckCircle size={36} color="var(--color-bordure)" style={{ margin: '0 auto 0.75rem' }} />
      <p style={{ margin: 0, fontWeight: 600 }}>Pas d'opération en cours</p>
      <p style={{ margin: '0.4rem 0 0', fontSize: '0.85rem' }}>
        La checklist sera disponible dès qu'une étape est démarrée.
      </p>
    </div>
  )

  return (
    <div>
      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1.25rem', padding: '0.85rem 1rem', background: 'var(--color-ydem-light)', borderRadius: '0.85rem', border: '2px solid var(--color-ydem)' }}>
        <ClipboardList size={22} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
        <div>
          <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-ydem-dark)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Checklist qualité
          </p>
          <p style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>
            {OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type}
          </p>
        </div>
      </div>

      <p style={{ margin: '0 0 1rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
        Coche les points au fur et à mesure. Le chef revérifiera à la validation.
      </p>

      <ChecklistFinWidget
        operationId={opEnCours.id}
        operationType={opEnCours.type}
        customChecklist={opEnCours.step_checklist ?? undefined}
        isChef={false}
      />

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
