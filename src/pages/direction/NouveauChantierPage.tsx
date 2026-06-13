import { useState, useEffect, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { OPERATION_LABELS, type OperationType, type Conteneur, type WorksiteType } from '@/types'
import { ChevronLeft, Plus, Trash2 } from 'lucide-react'

/* Étapes fixes pour le type "standard" (sans type de chantier sélectionné) */
const OPERATIONS_ORDRE: OperationType[] = [
  'installation', 'protection', 'sablage', 'rincage', 'peinture', 'repli',
]

interface ConsomRow {
  kind: 'abrasif' | 'petit' | 'epi'
  label: string
  qty: string
  unit: string
}

const DEFAULT_CONSOM: ConsomRow[] = [
  { kind: 'abrasif', label: 'Abrasif garnet G25',    qty: '', unit: 't' },
  { kind: 'petit',   label: 'Disques de meulage',    qty: '', unit: 'u' },
  { kind: 'petit',   label: 'Buses de sablage',      qty: '', unit: 'u' },
  { kind: 'epi',     label: 'Combinaisons jetables', qty: '', unit: 'u' },
]

const KIND_LABELS: Record<string, string> = {
  abrasif: 'Abrasif',
  petit:   'Petit consommable',
  epi:     'EPI jetables',
}

export default function NouveauChantierPage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  const [nom,       setNom]       = useState('')
  const [detail,    setDetail]    = useState('')
  const [client,    setClient]    = useState('')
  const [lieu,      setLieu]      = useState('')
  const [systeme,   setSysteme]   = useState('')
  const [paintSpec, setPaintSpec] = useState('')
  const [couches,   setCouches]   = useState('')
  const [conteneurId, setConteneurId] = useState<string>('')
  const [conteneurs,  setConteneurs]  = useState<Conteneur[]>([])

  /* Type de chantier */
  const [worksiteTypes,   setWorksiteTypes]   = useState<WorksiteType[]>([])
  const [worksiteTypeId,  setWorksiteTypeId]  = useState<string>('')
  const [selectedType,    setSelectedType]    = useState<WorksiteType | null>(null)

  /* Heures/jours prévus — deux modes :
     - standard : indexé par OperationType
     - custom   : indexé par step.id */
  const [heuresStd, setHeuresStd] = useState<Record<string, string>>({
    installation: '', protection: '', sablage: '', rincage: '', peinture: '', repli: '',
  })
  const [joursStd, setJoursStd] = useState<Record<string, string>>({
    installation: '', protection: '', sablage: '', rincage: '', peinture: '', repli: '',
  })
  const [heuresCustom, setHeuresCustom] = useState<Record<string, string>>({})
  const [joursCustom,  setJoursCustom]  = useState<Record<string, string>>({})

  const [consomRows, setConsomRows] = useState<ConsomRow[]>(DEFAULT_CONSOM)
  const [loading,    setLoading]    = useState(false)
  const [erreur,     setErreur]     = useState<string | null>(null)

  useEffect(() => {
    Promise.all([
      supabase.from('conteneurs').select('id, name, description').order('name'),
      supabase.from('worksite_types').select('*').order('created_at'),
    ]).then(([{ data: cont }, { data: types }]) => {
      setConteneurs((cont ?? []) as Conteneur[])
      setWorksiteTypes((types ?? []) as WorksiteType[])
    })
  }, [])

  function handleTypeChange(typeId: string) {
    setWorksiteTypeId(typeId)
    if (!typeId) {
      setSelectedType(null)
      setHeuresCustom({}); setJoursCustom({})
      return
    }
    const t = worksiteTypes.find(x => x.id === typeId) ?? null
    setSelectedType(t)
    if (t) {
      const h: Record<string, string> = {}
      const j: Record<string, string> = {}
      t.steps.forEach(s => { h[s.id] = ''; j[s.id] = '' })
      setHeuresCustom(h); setJoursCustom(j)
    }
  }

  function updateConsom(i: number, field: keyof ConsomRow, value: string) {
    setConsomRows(rows => rows.map((r, idx) => idx === i ? { ...r, [field]: value } : r))
  }
  function removeConsom(i: number) {
    setConsomRows(rows => rows.filter((_, idx) => idx !== i))
  }
  function addConsom(kind: 'abrasif' | 'petit' | 'epi') {
    const unit = kind === 'abrasif' ? 't' : 'u'
    setConsomRows(rows => [...rows, { kind, label: '', qty: '', unit }])
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    setLoading(true); setErreur(null)

    const { data: ws, error: wsErr } = await supabase
      .from('worksites')
      .insert({
        name:             nom.trim(),
        detail:           detail.trim() || null,
        client:           client.trim(),
        location:         lieu.trim(),
        paint_system:     systeme.trim() || null,
        paint_spec:       paintSpec.trim() || null,
        coats:            couches ? parseInt(couches) : null,
        status:           'preparation',
        created_by:       user.id,
        conteneur_id:     conteneurId || null,
        worksite_type_id: worksiteTypeId || null,
      })
      .select()
      .single()

    if (wsErr || !ws) {
      setErreur('Impossible de créer le chantier. Réessaie.')
      setLoading(false); return
    }

    /* Créer les opérations selon le type sélectionné ou le mode standard */
    let ops: object[]

    if (selectedType) {
      /* Étapes personnalisées depuis le type — embarque les 3 checklists */
      ops = selectedType.steps.map((step, i) => ({
        worksite_id:                  ws.id,
        type:                         'installation',  // type SQL par défaut (contrainte levée côté DB)
        custom_label:                 step.label,
        step_checklist:               step.checklist                ?? [],
        step_checklist_debut:         step.checklist_debut          ?? [],
        step_checklist_debut_confine: step.checklist_debut_confine  ?? [],
        order:                        i + 1,
        status:                       'a_venir',
        planned_hours:  heuresCustom[step.id] ? parseFloat(heuresCustom[step.id]) : null,
        planned_days:   joursCustom[step.id]  ? parseInt(joursCustom[step.id])    : null,
      }))
    } else {
      /* Mode standard — 6 étapes fixes */
      ops = OPERATIONS_ORDRE.map((type, i) => ({
        worksite_id:   ws.id,
        type,
        order:         i + 1,
        status:        'a_venir',
        planned_hours: heuresStd[type] ? parseFloat(heuresStd[type]) : null,
        planned_days:  joursStd[type]  ? parseInt(joursStd[type])    : null,
      }))
    }

    const { error: opsErr } = await supabase.from('operations').insert(ops)
    if (opsErr) {
      setErreur('Chantier créé mais erreur sur les opérations. Contacte le support.')
      setLoading(false); return
    }

    const consomValides = consomRows.filter(r => r.label.trim() && r.qty && parseFloat(r.qty) > 0)
    if (consomValides.length > 0) {
      await supabase.from('consumables_planned').insert(
        consomValides.map(r => ({
          worksite_id: ws.id, kind: r.kind, label: r.label.trim(),
          qty_planned: parseFloat(r.qty), unit: r.unit,
        }))
      )
    }

    setLoading(false)
    navigate('/direction/vue-ensemble')
  }

  /* Les étapes à afficher dans la section durée prévue */
  const isCustom = !!selectedType

  return (
    <div style={{ minHeight: '100svh', background: 'var(--color-fond)', display: 'flex', flexDirection: 'column' }}>
      <header className="page-header">
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.25rem' }} aria-label="Retour">
          <ChevronLeft size={22} /><span style={{ fontSize: '0.9rem' }}>Retour</span>
        </button>
        <h1 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Nouveau chantier</h1>
        <div style={{ width: '70px' }} />
      </header>

      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', padding: '1rem', paddingBottom: '2rem' }}>

        {/* Informations générales */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Informations générales
          </h2>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Type de chantier</label>
            <select className="input" value={worksiteTypeId} onChange={e => handleTypeChange(e.target.value)} style={{ appearance: 'auto' }}>
              <option value="">Sablage / Peinture standard (6 étapes)</option>
              {worksiteTypes.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            {selectedType && (
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                {selectedType.steps.length} étape{selectedType.steps.length > 1 ? 's' : ''} : {selectedType.steps.map(s => s.label).join(' → ')}
              </p>
            )}
          </div>

          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Nom du chantier *</label>
            <input className="input" required value={nom} onChange={e => setNom(e.target.value)} placeholder="Ex : Navire Mistral — Coque tribord" />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Détail / description</label>
            <input className="input" value={detail} onChange={e => setDetail(e.target.value)} placeholder="Ex : Sablage Sa 2.5 + époxy 2 couches" />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Client *</label>
            <input className="input" required value={client} onChange={e => setClient(e.target.value)} placeholder="Ex : Armement Méditerranée" />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Lieu *</label>
            <input className="input" required value={lieu} onChange={e => setLieu(e.target.value)} placeholder="Ex : Port de Marseille — Bassin J4" />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Conteneur affecté</label>
            <select className="input" value={conteneurId} onChange={e => setConteneurId(e.target.value)} style={{ appearance: 'auto' }}>
              <option value="">Aucun</option>
              {conteneurs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        {/* Système de peinture */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Application du système peinture
          </h2>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Système</label>
            <input className="input" value={systeme} onChange={e => setSysteme(e.target.value)} placeholder="Ex : Époxy zinc phosphate + époxy intermédiaire" />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>Nombre de couches</label>
            <input className="input" type="number" min="1" max="10" value={couches} onChange={e => setCouches(e.target.value)} placeholder="Ex : 2" style={{ maxWidth: '120px' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
              Spécifications techniques
              <span style={{ fontWeight: 400, color: 'var(--color-texte-doux)', marginLeft: '0.4rem', fontSize: '0.8rem' }}>(DFT, produits, normes…)</span>
            </label>
            <textarea className="input" value={paintSpec} onChange={e => setPaintSpec(e.target.value)} rows={3}
              placeholder="Ex : Primaire époxy ZP 60 µm DFT min · Intermédiaire époxy 80 µm — Normes ISO 12944-5, Sa 2.5"
              style={{ resize: 'vertical', fontFamily: 'inherit', fontSize: '0.9rem' }} />
          </div>
        </div>

        {/* Durée prévue */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Durée prévue par étape
          </h2>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
            Laisse vide si non connu.
          </p>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span style={{ flex: 1 }} />
            <span style={{ width: '80px', textAlign: 'center', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>Heures</span>
            <span style={{ width: '80px', textAlign: 'center', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>Jours</span>
          </div>

          {isCustom ? (
            /* Étapes du type sélectionné */
            selectedType!.steps.map((step, i) => (
              <div key={step.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span style={{ flex: 1, fontSize: '0.9rem' }}>
                  <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.4rem' }}>{i + 1}.</span>
                  {step.label}
                </span>
                <input className="input" type="number" min="0" step="0.5"
                  value={heuresCustom[step.id] ?? ''}
                  onChange={e => setHeuresCustom(h => ({ ...h, [step.id]: e.target.value }))}
                  placeholder="—" style={{ width: '80px', textAlign: 'center' }} />
                <input className="input" type="number" min="1" step="1"
                  value={joursCustom[step.id] ?? ''}
                  onChange={e => setJoursCustom(j => ({ ...j, [step.id]: e.target.value }))}
                  placeholder="—" style={{ width: '80px', textAlign: 'center' }} />
              </div>
            ))
          ) : (
            /* 6 étapes standard */
            OPERATIONS_ORDRE.map((type, i) => (
              <div key={type} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span style={{ flex: 1, fontSize: '0.9rem' }}>
                  <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.4rem' }}>{i + 1}.</span>
                  {OPERATION_LABELS[type]}
                </span>
                <input className="input" type="number" min="0" step="0.5"
                  value={heuresStd[type]}
                  onChange={e => setHeuresStd(h => ({ ...h, [type]: e.target.value }))}
                  placeholder="—" style={{ width: '80px', textAlign: 'center' }} />
                <input className="input" type="number" min="1" step="1"
                  value={joursStd[type]}
                  onChange={e => setJoursStd(j => ({ ...j, [type]: e.target.value }))}
                  placeholder="—" style={{ width: '80px', textAlign: 'center' }} />
              </div>
            ))
          )}
        </div>

        {/* Consommables */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Consommables prévus
          </h2>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
            Remplis les quantités prévues. Les lignes sans quantité seront ignorées. Abrasif en tonnes (t).
          </p>

          {(['abrasif', 'petit', 'epi'] as const).map(kind => {
            const rows = consomRows.map((r, i) => ({ ...r, i })).filter(r => r.kind === kind)
            return (
              <div key={kind}>
                <p style={{ margin: '0 0 0.4rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {KIND_LABELS[kind]}
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {rows.map(row => (
                    <div key={row.i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <input className="input" value={row.label} onChange={e => updateConsom(row.i, 'label', e.target.value)} placeholder="Article" style={{ flex: 1 }} />
                      <input className="input" type="number" min="0" step={kind === 'abrasif' ? '0.1' : 'any'}
                        value={row.qty} onChange={e => updateConsom(row.i, 'qty', e.target.value)}
                        placeholder="Qté" style={{ width: '72px', textAlign: 'center' }} />
                      <span style={{ fontSize: '0.8rem', color: 'var(--color-texte-doux)', minWidth: '22px', fontWeight: 600 }}>{row.unit}</span>
                      <button type="button" onClick={() => removeConsom(row.i)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '0.25rem', flexShrink: 0 }}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => addConsom(kind)}
                    style={{ background: 'none', border: '1.5px dashed var(--color-bordure)', borderRadius: '0.5rem', padding: '0.4rem 0.75rem', cursor: 'pointer', color: 'var(--color-texte-doux)', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Plus size={14} /> Ajouter un {KIND_LABELS[kind].toLowerCase()}
                  </button>
                </div>
              </div>
            )
          })}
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
