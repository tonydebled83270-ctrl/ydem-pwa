import { FileText } from 'lucide-react'

export default function RapportPage() {
  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Rapport</h1>
      <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
        <FileText size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
        <p style={{ margin: 0, fontWeight: 500 }}>Phase 5 — à venir</p>
        <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
          Rapports d'avancement quotidien et de fin de chantier, verrouillés à la validation.
        </p>
      </div>
    </div>
  )
}
