import { HardHat } from 'lucide-react'

export default function ChefChantierPage() {
  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Le chantier</h1>
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
        <HardHat size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
        <p style={{ margin: 0, fontWeight: 500 }}>Phase 1 — à venir</p>
        <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
          Vue des 6 opérations, voyants avancement, gestion de l'opération active.
        </p>
      </div>
    </div>
  )
}
