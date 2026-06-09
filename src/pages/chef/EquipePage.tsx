import { Users } from 'lucide-react'

export default function EquipePage() {
  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Équipe & heures</h1>
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
        <Users size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
        <p style={{ margin: 0, fontWeight: 500 }}>Phase 2 — à venir</p>
        <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
          Feuilles de présence, pointage manuel, corrections tracées.
        </p>
      </div>
    </div>
  )
}
