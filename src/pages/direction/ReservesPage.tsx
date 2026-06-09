import { AlertCircle } from 'lucide-react'

export default function ReservesPage() {
  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Réserves</h1>
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
        <AlertCircle size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
        <p style={{ margin: 0, fontWeight: 500 }}>Phase 3 — à venir</p>
        <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
          Vue transversale de toutes les réserves ouvertes sur tous les chantiers.
        </p>
      </div>
    </div>
  )
}
