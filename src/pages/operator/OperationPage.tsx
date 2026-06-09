import { Wrench } from 'lucide-react'

export default function OperationPage() {
  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Mon opération</h1>
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
        <Wrench size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
        <p style={{ margin: 0, fontWeight: 500 }}>Phase 1 — à venir</p>
        <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
          Affichera l'opération en cours, le pointage et le guide opérateur.
        </p>
      </div>
    </div>
  )
}
