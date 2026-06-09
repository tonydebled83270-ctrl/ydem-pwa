import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { OPERATION_LABELS, type OperationType } from '@/types'
import { ChevronLeft, Plus } from 'lucide-react'

const OPERATIONS_ORDRE: OperationType[] = [
  'installation', 'protection', 'sablage', 'rincage', 'peinture', 'repli',
]

export default function NouveauChantierPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  const [nom, setNom]               = useState('')
  const [detail, setDetail]         = useState('')
  const [client, setClient]         = useState('')
  const [lieu, setLieu]             = useState('')
  const [systeme, setSysteme]       = useState('')
  const [couches, setCouches]       = useState('')
  /* Heures prévues par opération */
  const [heures, setHeures] = useState<Record<OperationType, string>>({
    installation: '', protection: '', sablage: '',
    rincage: '', peinture: '', repli: '',
  })

  const [loading, setLoading] = useState(false)
  const [erreur, setErreur]   = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setLoading(true)
    setErreur(null)

    /* 1. Crée le chantier */
    const { data: ws, error: wsErr } = await supabase
      .from('worksites')
      .insert({
        name:         nom.trim(),
        detail:       detail.trim() || null,
        client:       client.trim(),
        location:     lieu.trim(),
        paint_system: systeme.trim() || null,
        coats:        couches ? parseInt(couches) : null,
        status:       'preparation',
        created_by:   user.id,
      })
      .select()
      .single()

    if (wsErr || !ws) {
      setErreur('Impossible de créer le chantier. Réessaie.')
      setLoading(false)
      return
    }

    /* 2. Crée les 6 opérations dans l'ordre */
    const ops = OPERATIONS_ORDRE.map((type, i) => ({
      worksite_id:   ws.id,
      type,
      order:         i + 1,
      status:        'a_venir',
      planned_hours: heures[type] ? parseFloat(heures[type]) : null,
    }))

    const { error: opsErr } = await supabase.from('operations').insert(ops)

    if (opsErr) {
      setErreur('Chantier créé mais erreur sur les opérations. Contacte le support.')
      setLoading(false)
      return
    }

    setLoading(false)
    navigate('/direction/vue-ensemble')
  }

  return (
    <div style={{ minHeight: '100svh', background: 'var(--color-fond)', display: 'flex', flexDirection: 'column' }}>
      {/* En-tête autonome */}
      <header className="page-header">
        <button
          onClick={() => navigate(-1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
          aria-label="Retour"
        >
          <ChevronLeft size={22} />
          <span style={{ fontSize: '0.9rem' }}>Retour</span>
        </button>
        <h1 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Nouveau chantier</h1>
        <div style={{ width: '70px' }} />{/* équilibre visuel */}
      </header>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1rem', paddingBottom: '2rem' }}>

        {/* Infos générales */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Informations générales
          </h2>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Nom du chantier *
            </label>
            <input className="input" required value={nom} onChange={e => setNom(e.target.value)}
              placeholder="Ex : Navire Mistral — Coque tribord" />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Détail / description
            </label>
            <input className="input" value={detail} onChange={e => setDetail(e.target.value)}
              placeholder="Ex : Sablage Sa 2.5 + époxy 2 couches" />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Client *
            </label>
            <input className="input" required value={client} onChange={e => setClient(e.target.value)}
              placeholder="Ex : Armement Méditerranée" />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Lieu *
            </label>
            <input className="input" required value={lieu} onChange={e => setLieu(e.target.value)}
              placeholder="Ex : Port de Marseille — Bassin J4" />
          </div>
        </div>

        {/* Système de peinture */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Système de peinture
          </h2>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Système
            </label>
            <input className="input" value={systeme} onChange={e => setSysteme(e.target.value)}
              placeholder="Ex : Époxy zinc phosphate + époxy intermédiaire" />
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Nombre de couches
            </label>
            <input className="input" type="number" min="1" max="10" value={couches}
              onChange={e => setCouches(e.target.value)} placeholder="Ex : 2" style={{ maxWidth: '120px' }} />
          </div>
        </div>

        {/* Prévisionnel heures par opération */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Heures prévues par opération
          </h2>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
            Laisse vide si non connu pour l'instant.
          </p>

          {OPERATIONS_ORDRE.map((type, i) => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ flex: 1, fontSize: '0.9rem' }}>
                <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.4rem' }}>{i + 1}.</span>
                {OPERATION_LABELS[type]}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.5"
                  value={heures[type]}
                  onChange={e => setHeures(h => ({ ...h, [type]: e.target.value }))}
                  placeholder="—"
                  style={{ width: '80px', textAlign: 'center' }}
                />
                <span style={{ fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>h</span>
              </div>
            </div>
          ))}
        </div>

        {erreur && (
          <p role="alert" style={{ color: 'var(--color-alerte-rouge)', fontSize: '0.9rem', margin: 0, padding: '0.6rem 0.9rem', background: '#fee2e2', borderRadius: '0.5rem' }}>
            {erreur}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-lg btn-full" disabled={loading}>
          <Plus size={20} />
          {loading ? 'Création en cours…' : 'Créer le chantier'}
        </button>
      </form>
    </div>
  )
}
