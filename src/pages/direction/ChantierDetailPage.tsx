import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { OPERATION_LABELS, type OperationType, type Operation, type TimeEntry, type Worksite } from '@/types'
import ConsommablesSection from '@/components/ConsommablesSection'
import { ChevronLeft, Loader, CheckCircle, Circle, AlertCircle, Pencil, Check, X } from 'lucide-react'

function minutesToHours(min: number) {
  return Math.round((min / 60) * 10) / 10
}

function computeActualHours(entries: TimeEntry[]): number {
  return entries
    .filter(e => e.clock_out)
    .reduce((sum, e) => {
      const t1 = new Date(e.clock_in).getTime()
      const t2 = new Date(e.clock_out as string).getTime()
      if (isNaN(t1) || isNaN(t2) || t2 <= t1) return sum
      return sum + Math.max(0, minutesToHours((t2 - t1) / 60000 - (e.pause_min ?? 0)))
    }, 0)
}

type Voyant = 'vert' | 'orange' | 'rouge' | 'neutre'

function heuresVoyant(planned: number | null, actual: number): Voyant {
  if (!planned || planned <= 0) return 'neutre'
  const ecart = ((actual - planned) / planned) * 100
  if (ecart <= 0)  return 'vert'
  if (ecart <= 15) return 'orange'
  return 'rouge'
}

const VOYANT_CFG: Record<Voyant, { bg: string; color: string; label: string }> = {
  vert:   { bg: '#dcfce7', color: '#16a34a', label: '● Conforme' },
  orange: { bg: '#fff7ed', color: '#ea580c', label: '● Attention' },
  rouge:  { bg: '#fee2e2', color: '#dc2626', label: '● Dépassement' },
  neutre: { bg: '#f1f5f9', color: '#6b7f8f', label: '● Sans prévu' },
}

const OP_STATUS_CFG: Record<string, { color: string }> = {
  a_venir:  { color: '#94a3b8' },
  en_cours: { color: '#1e7aad' },
  terminee: { color: '#16a34a' },
}

export default function ChantierDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user } = useAuth()

  const [worksite,    setWorksite]    = useState<Worksite | null>(null)
  const [operations,  setOperations]  = useState<Operation[]>([])
  const [timeentries, setTimeentries] = useState<TimeEntry[]>([])
  const [loading,     setLoading]     = useState(true)

  /* État du formulaire d'édition des prévisions */
  const [editMode,   setEditMode]   = useState(false)
  const [editH,      setEditH]      = useState<Record<string, string>>({})
  const [editJ,      setEditJ]      = useState<Record<string, string>>({})
  const [saving,     setSaving]     = useState(false)

  /* Tablette assignée */
  const [chefs,        setChefs]        = useState<{ id: string; name: string }[]>([])
  const [assignedChef, setAssignedChef] = useState<string>('')
  const [savingAssign, setSavingAssign] = useState(false)

  const canEdit = user?.role === 'gestion' || user?.role === 'admin'

  useEffect(() => {
    if (!id) return
    async function load() {
      const [{ data: ws }, { data: ops }, { data: te }, { data: chefList }] = await Promise.all([
        supabase.from('worksites').select('*').eq('id', id).single(),
        supabase.from('operations').select('*').eq('worksite_id', id).order('"order"', { ascending: true }),
        supabase.from('timeentries').select('*').eq('worksite_id', id),
        supabase.from('users').select('id, name').eq('role', 'chef').order('name'),
      ])
      if (ws) {
        setWorksite(ws as Worksite)
        setAssignedChef((ws as Worksite).assigned_chef_id ?? '')
      }
      setOperations((ops ?? []) as Operation[])
      setTimeentries((te ?? []) as TimeEntry[])
      setChefs((chefList ?? []) as { id: string; name: string }[])
      setLoading(false)
    }
    load()
  }, [id])

  function openEdit() {
    const h: Record<string, string> = {}
    const j: Record<string, string> = {}
    operations.forEach(op => {
      h[op.id] = op.planned_hours != null ? String(op.planned_hours) : ''
      j[op.id] = op.planned_days  != null ? String(op.planned_days)  : ''
    })
    setEditH(h); setEditJ(j); setEditMode(true)
  }

  async function saveAssign() {
    if (!id) return
    setSavingAssign(true)
    await supabase
      .from('worksites')
      .update({ assigned_chef_id: assignedChef || null })
      .eq('id', id)
    setSavingAssign(false)
  }

  async function saveEdit() {
    setSaving(true)
    for (const op of operations) {
      const newH = editH[op.id] !== '' ? parseFloat(editH[op.id]) : null
      const newD = editJ[op.id] !== '' ? parseInt(editJ[op.id])   : null
      const changedH = newH !== op.planned_hours
      const changedD = newD !== op.planned_days
      if (!changedH && !changedD) continue

      const update: Record<string, unknown> = {}

      if (changedH) {
        /* Mémoriser la valeur initiale la première fois qu'on modifie */
        if (op.initial_planned_hours == null && op.planned_hours != null) {
          update.initial_planned_hours = op.planned_hours
        }
        update.planned_hours = newH
      }
      if (changedD) {
        if (op.initial_planned_days == null && op.planned_days != null) {
          update.initial_planned_days = op.planned_days
        }
        update.planned_days = newD
      }

      await supabase.from('operations').update(update).eq('id', op.id)
    }

    const { data: ops } = await supabase
      .from('operations').select('*').eq('worksite_id', id).order('"order"', { ascending: true })
    setOperations((ops ?? []) as Operation[])
    setSaving(false)
    setEditMode(false)
  }

  if (loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh', background: 'var(--color-fond)', justifyContent: 'center', alignItems: 'center' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  if (!worksite) return (
    <div style={{ minHeight: '100svh', background: 'var(--color-fond)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ color: 'var(--color-texte-doux)' }}>Chantier introuvable.</p>
    </div>
  )

  const totalPlanifie = operations.reduce((s, o) => s + (o.planned_hours ?? 0), 0)
  const totalRealise  = computeActualHours(timeentries)
  const voyantGlobal  = heuresVoyant(totalPlanifie, totalRealise)
  const vcGlobal      = VOYANT_CFG[voyantGlobal]

  return (
    <div style={{ minHeight: '100svh', background: 'var(--color-fond)', display: 'flex', flexDirection: 'column' }}>
      <header className="page-header">
        <button
          onClick={() => navigate(-1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
        >
          <ChevronLeft size={22} />
          <span style={{ fontSize: '0.9rem' }}>Retour</span>
        </button>
        <h1 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>{worksite.name}</h1>
        <div style={{ width: '70px' }} />
      </header>

      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        {/* Résumé chantier */}
        <div className="card">
          <p style={{ margin: '0 0 0.15rem', fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-texte)' }}>{worksite.name}</p>
          <p style={{ margin: '0 0 0.1rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
            {worksite.client} · {worksite.location}
          </p>
          {worksite.paint_system && (
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
              {worksite.paint_system}{worksite.coats ? ` · ${worksite.coats} couche(s)` : ''}
            </p>
          )}
          {worksite.paint_spec && (
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)', fontStyle: 'italic', lineHeight: 1.4 }}>
              {worksite.paint_spec}
            </p>
          )}
        </div>

        {/* Heures globales */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
              Heures
            </h2>
            <span style={{ background: vcGlobal.bg, color: vcGlobal.color, borderRadius: '4px', padding: '0.15rem 0.65rem', fontSize: '0.72rem', fontWeight: 700 }}>
              {vcGlobal.label}
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
            {[
              { label: 'Prévu', val: totalPlanifie > 0 ? `${totalPlanifie} h` : '—' },
              { label: 'Réalisé', val: `${Math.round(totalRealise * 10) / 10} h` },
              { label: 'Écart', val: totalPlanifie > 0 ? `${totalRealise - totalPlanifie >= 0 ? '+' : ''}${Math.round((totalRealise - totalPlanifie) * 10) / 10} h` : '—' },
            ].map(item => (
              <div key={item.label} style={{ textAlign: 'center', background: 'var(--color-fond)', borderRadius: '0.5rem', padding: '0.5rem 0.25rem' }}>
                <p style={{ margin: 0, fontSize: '0.65rem', color: 'var(--color-texte-doux)' }}>{item.label}</p>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{item.val}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Prévisions par opération */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
              Par opération
            </h2>
            {canEdit && !editMode && (
              <button onClick={openEdit}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-ydem)', fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem', padding: 0 }}>
                <Pencil size={14} /> Modifier les prévisions
              </button>
            )}
            {canEdit && editMode && (
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => setEditMode(false)}
                  style={{ background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '6px', cursor: 'pointer', color: 'var(--color-texte-doux)', fontSize: '0.82rem', padding: '0.2rem 0.6rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <X size={13} /> Annuler
                </button>
                <button onClick={saveEdit} disabled={saving}
                  style={{ background: 'var(--color-ydem)', border: 'none', borderRadius: '6px', cursor: 'pointer', color: '#fff', fontSize: '0.82rem', fontWeight: 700, padding: '0.2rem 0.7rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  {saving ? <Loader size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={13} />}
                  Sauvegarder
                </button>
              </div>
            )}
          </div>

          {editMode && (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.78rem', color: 'var(--color-texte-doux)', fontStyle: 'italic' }}>
              Si une valeur existait, elle sera conservée comme référence initiale. La valeur modifiée apparaîtra dans les rapports avec la mention "initialement X h".
            </p>
          )}

          {/* En-têtes colonnes si edit */}
          {editMode && (
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.4rem', paddingLeft: '1.5rem' }}>
              <span style={{ flex: 1, fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase' }}>Opération</span>
              <span style={{ width: '72px', textAlign: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>Heures</span>
              <span style={{ width: '72px', textAlign: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>Jours</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {operations.map(op => {
              const entries = timeentries.filter(e => e.operation_id === op.id)
              const actual  = computeActualHours(entries)
              const vc      = VOYANT_CFG[heuresVoyant(op.planned_hours, actual)]
              const scfg    = OP_STATUS_CFG[op.status] ?? OP_STATUS_CFG['a_venir']
              const hasModifiedH = op.initial_planned_hours != null && op.initial_planned_hours !== op.planned_hours
              const hasModifiedD = op.initial_planned_days  != null && op.initial_planned_days  !== op.planned_days

              if (editMode) {
                return (
                  <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <div style={{ color: scfg.color, flexShrink: 0 }}>
                      {op.status === 'terminee' ? <CheckCircle size={15} /> : op.status === 'en_cours' ? <Loader size={15} style={{ animation: 'spin 2s linear infinite' }} /> : <Circle size={15} />}
                    </div>
                    <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 500 }}>{OPERATION_LABELS[op.type as OperationType] ?? op.type}</span>
                    <input
                      className="input" type="number" min="0" step="0.5" placeholder="—"
                      value={editH[op.id] ?? ''}
                      onChange={e => setEditH(h => ({ ...h, [op.id]: e.target.value }))}
                      style={{ width: '72px', textAlign: 'center', padding: '0.3rem 0.4rem', fontSize: '0.85rem' }}
                    />
                    <input
                      className="input" type="number" min="1" step="1" placeholder="—"
                      value={editJ[op.id] ?? ''}
                      onChange={e => setEditJ(j => ({ ...j, [op.id]: e.target.value }))}
                      style={{ width: '72px', textAlign: 'center', padding: '0.3rem 0.4rem', fontSize: '0.85rem' }}
                    />
                  </div>
                )
              }

              return (
                <div key={op.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.6rem 0.75rem', background: 'var(--color-fond)', borderRadius: '0.65rem' }}>
                  <div style={{ color: scfg.color, flexShrink: 0, paddingTop: '0.1rem' }}>
                    {op.status === 'terminee' ? <CheckCircle size={16} /> : op.status === 'en_cours' ? <Loader size={16} style={{ animation: 'spin 2s linear infinite' }} /> : <Circle size={16} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 500 }}>{OPERATION_LABELS[op.type as OperationType] ?? op.type}</span>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-texte-doux)', marginTop: '0.1rem' }}>
                      {/* Heures */}
                      {op.planned_hours != null ? (
                        <span>
                          {op.planned_hours} h prévues
                          {hasModifiedH && (
                            <span style={{ marginLeft: '0.35rem', color: '#94a3b8', fontStyle: 'italic' }}>
                              (init. {op.initial_planned_hours} h)
                            </span>
                          )}
                        </span>
                      ) : <span>Heures non renseignées</span>}
                      {' · '}
                      {/* Réalisé */}
                      <span style={{ fontWeight: 600, color: scfg.color }}>{Math.round(actual * 10) / 10} h réalisées</span>
                      {/* Jours */}
                      {op.planned_days != null && (
                        <span>
                          {' · '}{op.planned_days} j
                          {hasModifiedD && (
                            <span style={{ marginLeft: '0.35rem', color: '#94a3b8', fontStyle: 'italic' }}>
                              (init. {op.initial_planned_days} j)
                            </span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  {op.planned_hours != null && (
                    <span style={{ background: vc.bg, color: vc.color, borderRadius: '4px', padding: '0.1rem 0.5rem', fontSize: '0.65rem', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {vc.label}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Consommables */}
        <div className="card">
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
            Consommables
          </h2>
          <ConsommablesSection worksiteId={worksite.id} canAddVariance={false} />
        </div>

        {/* Tablette assignée */}
        {canEdit && (
          <div className="card">
            <h2 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
              Tablette assignée
            </h2>
            <p style={{ margin: '0 0 0.65rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
              Le chef sélectionné voit ce chantier en priorité sur sa tablette.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <select
                className="input" value={assignedChef}
                onChange={e => setAssignedChef(e.target.value)}
                style={{ flex: 1, appearance: 'auto' }}
              >
                <option value="">Aucune tablette assignée</option>
                {chefs.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <button
                onClick={saveAssign} disabled={savingAssign}
                style={{ background: 'var(--color-ydem)', border: 'none', borderRadius: '6px', cursor: 'pointer', color: '#fff', fontSize: '0.82rem', fontWeight: 700, padding: '0.45rem 0.9rem', display: 'flex', alignItems: 'center', gap: '0.3rem', whiteSpace: 'nowrap' }}
              >
                {savingAssign
                  ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  : <Check size={14} />}
                Assigner
              </button>
            </div>
          </div>
        )}

        {/* Réserves */}
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
              Réserves qualité
            </h2>
            <button
              onClick={() => navigate('/direction/reserves')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-ydem)', fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem', padding: 0 }}>
              <AlertCircle size={14} /> Voir toutes
            </button>
          </div>
        </div>

      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
