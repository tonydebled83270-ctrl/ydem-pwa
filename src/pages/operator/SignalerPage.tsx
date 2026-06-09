import { AlertTriangle } from 'lucide-react'

export default function SignalerPage() {
  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Signaler</h1>

      {/* Les 3 niveaux de signalement — seront fonctionnels en Phase 4 */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div className="card" style={{ borderLeft: '4px solid var(--color-ydem)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertTriangle size={22} color="var(--color-ydem)" />
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>Niveau 1 — Information / Besoin</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                Manque de matériel, besoin logistique…
              </p>
            </div>
          </div>
        </div>

        <div className="card" style={{ borderLeft: '4px solid var(--color-alerte-orange)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertTriangle size={22} color="var(--color-alerte-orange)" />
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>Niveau 2 — Blocage chantier</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                Le travail ne peut pas continuer — notifie le chef.
              </p>
            </div>
          </div>
        </div>

        <div className="card" style={{ borderLeft: '4px solid var(--color-alerte-rouge)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertTriangle size={22} color="var(--color-alerte-rouge)" />
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>Niveau 3 — Urgence sécurité</p>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                Danger immédiat — alerte forte.
              </p>
            </div>
          </div>
          <button
            className="btn btn-danger btn-full"
            style={{ marginTop: '0.75rem' }}
            onClick={() => alert('🚨 Urgence sécurité — contacte immédiatement le chef')}
          >
            <AlertTriangle size={18} />
            Signaler une urgence
          </button>
        </div>

        <p style={{ textAlign: 'center', color: 'var(--color-texte-doux)', fontSize: '0.85rem' }}>
          Formulaire complet disponible en Phase 4
        </p>
      </div>
    </div>
  )
}
