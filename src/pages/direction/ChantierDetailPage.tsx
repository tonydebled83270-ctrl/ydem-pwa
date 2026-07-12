import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { OPERATION_LABELS, type OperationType, type Operation, type TimeEntry, type Worksite } from '@/types'
import ConsommablesSection from '@/components/ConsommablesSection'
import { ChevronLeft, Loader, CheckCircle, Circle, AlertCircle, Pencil, Check, X } from 'lucide-react'

function computeActualHours(entries: TimeEntry[]): number {
  let total = 0
  for (const e of entries) {
    if (!e.clock_in || !e.clock_out) continue
    const [iH, iM] = e.clock_in.split(':').map(Number)
    const [oH, oM] = e.clock_out.split(':').map(Number)
    if (isNaN(iH) || isNaN(oH)) continue
    total += Math.max(0, (oH * 60 + oM - iH * 60 - iM - (e.pause_min ?? 0)) / 60)
  }
  return total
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
  const [reserves,    setReserves]    = useState<any[]>([])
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
      const [{ data: ws }, { data: ops }, { data: te }, { data: chefList }, { data: resData }] = await Promise.all([
        supabase.from('worksites').select('id,name,detail,client,location,paint_system,paint_spec,coats,status,created_by,created_at,conteneur_id,assigned_chef_id,worksite_type_id').eq('id', id).single(),
        supabase.from('operations').select('id,worksite_id,type,order,status,planned_hours,planned_days,initial_planned_hours,initial_planned_days,started_at,validated_at,validated_by,reopened,custom_label,step_checklist').eq('worksite_id', id).order('"order"', { ascending: true }),
        supabase.from('timeentries').select('user_id,worksite_id,operation_id,clock_in,clock_out,pause_min,source,corrected_at').eq('worksite_id', id),
        supabase.from('users').select('id, name').eq('role', 'chef').order('name'),
        supabase.from('reserves').select('*').eq('worksite_id', id).order('created_at', { ascending: false }).limit(200),
      ])
      if (ws) {
        setWorksite(ws as Worksite)
        setAssignedChef((ws as Worksite).assigned_chef_id ?? '')
      }
      setOperations((ops ?? []) as Operation[])
      setTimeentries((te ?? []) as TimeEntry[])
      setChefs((chefList ?? []) as { id: string; name: string }[])
      setReserves((resData ?? []) as any[])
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
      .from('operations').select('id,worksite_id,type,order,status,planned_hours,planned_days,initial_planned_hours,initial_planned_days,started_at,validated_at,validated_by,reopened,custom_label,step_checklist').eq('worksite_id', id).order('"order"', { ascending: true })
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

          {/* Bilan par étape (lecture) */}
          {!editMode && (() => {
            type OpBilan = { label: string; actual: number; planned: number | null; pct: number | null; voyant: Voyant; status: string }
            const bilans: OpBilan[] = operations.map(op => {
              const entries = timeentries.filter(e => e.operation_id === op.id)
              const actual  = computeActualHours(entries)
              const planned = op.planned_hours ?? null
              const pct     = planned && planned > 0 ? Math.round(((actual - planned) / planned) * 100) : null
              return {
                label:   op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type,
                actual, planned, pct,
                voyant:  heuresVoyant(planned, actual),
                status:  op.status,
              }
            })

            const terminees  = bilans.filter(b => b.status === 'terminee')
            if (terminees.length === 0) {
              /* Aucune opération terminée — garder le résumé des dépassements actifs */
              const overruns = bilans.filter(b => b.status !== 'a_venir' && b.voyant !== 'vert' && b.voyant !== 'neutre' && b.planned)
              if (overruns.length === 0) return null
              const hasCritical = overruns.some(o => o.voyant === 'rouge')
              return (
                <div style={{ marginBottom: '0.75rem', padding: '0.7rem 0.9rem', background: hasCritical ? '#fee2e2' : '#fff7ed', borderRadius: '0.55rem', border: `1px solid ${hasCritical ? '#fca5a5' : '#fde68a'}` }}>
                  <p style={{ margin: '0 0 0.4rem', fontSize: '0.7rem', fontWeight: 700, color: hasCritical ? '#dc2626' : '#92400e', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Étapes en dépassement en cours
                  </p>
                  {overruns.map(o => (
                    <div key={o.label} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.3rem' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 500, color: '#1e293b', flex: 1 }}>{o.label}</span>
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: o.voyant === 'rouge' ? '#dc2626' : '#ea580c' }}>
                        {o.actual.toFixed(1)} h / {o.planned} h
                      </span>
                      {o.pct !== null && (
                        <span style={{ fontSize: '0.72rem', color: o.voyant === 'rouge' ? '#dc2626' : '#ea580c', whiteSpace: 'nowrap' }}>
                          ({o.pct > 0 ? '+' : ''}{o.pct} %)
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )
            }

            /* Au moins une opération terminée — bilan de fin */
            const nbConformes = terminees.filter(b => b.voyant === 'vert' || b.voyant === 'neutre').length
            const nbAttention = terminees.filter(b => b.voyant === 'orange').length
            const nbDepasse   = terminees.filter(b => b.voyant === 'rouge').length

            return (
              <div style={{ marginBottom: '0.75rem', background: 'var(--color-fond)', borderRadius: '0.65rem', overflow: 'hidden' }}>
                {/* Bandeau résumé */}
                <div style={{ display: 'flex', gap: '0.5rem', padding: '0.6rem 0.75rem', borderBottom: '1px solid var(--color-bordure)' }}>
                  {nbConformes > 0 && (
                    <span style={{ flex: 1, textAlign: 'center', background: '#dcfce7', color: '#16a34a', borderRadius: '0.5rem', padding: '0.3rem 0.25rem', fontSize: '0.78rem', fontWeight: 700 }}>
                      ✓ {nbConformes} conforme{nbConformes > 1 ? 's' : ''}
                    </span>
                  )}
                  {nbAttention > 0 && (
                    <span style={{ flex: 1, textAlign: 'center', background: '#fff7ed', color: '#ea580c', borderRadius: '0.5rem', padding: '0.3rem 0.25rem', fontSize: '0.78rem', fontWeight: 700 }}>
                      ⚠ {nbAttention} attention
                    </span>
                  )}
                  {nbDepasse > 0 && (
                    <span style={{ flex: 1, textAlign: 'center', background: '#fee2e2', color: '#dc2626', borderRadius: '0.5rem', padding: '0.3rem 0.25rem', fontSize: '0.78rem', fontWeight: 700 }}>
                      ✗ {nbDepasse} dépassement{nbDepasse > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                {/* Détail par étape terminée */}
                {terminees.map(b => {
                  const vc = VOYANT_CFG[b.voyant]
                  return (
                    <div key={b.label} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.55rem 0.75rem', borderBottom: '1px solid var(--color-bordure)' }}>
                      <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 500, color: 'var(--color-texte)' }}>{b.label}</span>
                      <span style={{ fontSize: '0.82rem', color: 'var(--color-texte-doux)', whiteSpace: 'nowrap' }}>
                        {b.actual.toFixed(1)} h{b.planned ? ` / ${b.planned} h` : ''}
                      </span>
                      <span style={{ background: vc.bg, color: vc.color, borderRadius: '4px', padding: '0.2rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap', minWidth: '80px', textAlign: 'center' }}>
                        {b.pct !== null
                          ? (b.pct <= 0 ? `✓ ${Math.abs(b.pct)} % sous` : `${b.pct > 15 ? '✗' : '⚠'} +${b.pct} %`)
                          : '— sans prévu'}
                      </span>
                    </div>
                  )
                })}
              </div>
            )
          })()}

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
                    <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 500 }}>{op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type}</span>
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
                    <span style={{ fontSize: '0.82rem', fontWeight: 500 }}>{op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type}</span>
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
                    <span style={{ background: vc.bg, color: vc.color, borderRadius: '4px', padding: '0.2rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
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
        {(() => {
          const ouvertes  = reserves.filter(r => r.status === 'ouverte')
          const traitees  = reserves.filter(r => r.status === 'traitee')
          const critiques = ouvertes.filter(r => r.severity === 'critique')

          const SEV_CFG: Record<string, { color: string; bg: string; label: string }> = {
            faible:   { color: '#1e7aad', bg: '#e8f4fc', label: 'Faible'   },
            moyenne:  { color: '#b45309', bg: '#fff7ed', label: 'Moyenne'  },
            critique: { color: '#dc2626', bg: '#fee2e2', label: 'Critique' },
          }

          return (
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: reserves.length > 0 ? '0.75rem' : 0 }}>
                <h2 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--color-texte-doux)', letterSpacing: '0.05em' }}>
                  Réserves qualité
                  {reserves.length > 0 && (
                    <span style={{ marginLeft: '0.5rem', fontSize: '0.75rem', fontWeight: 700,
                      color: critiques.length > 0 ? '#dc2626' : ouvertes.length > 0 ? '#b45309' : '#16a34a',
                      background: critiques.length > 0 ? '#fee2e2' : ouvertes.length > 0 ? '#fff7ed' : '#dcfce7',
                      padding: '0.1rem 0.45rem', borderRadius: '999px', textTransform: 'none', letterSpacing: 0 }}>
                      {ouvertes.length > 0 ? `${ouvertes.length} ouverte${ouvertes.length > 1 ? 's' : ''}` : 'Tout levé'}
                    </span>
                  )}
                </h2>
                <button
                  onClick={() => navigate('/direction/reserves')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-ydem)', fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem', padding: 0 }}>
                  <AlertCircle size={14} /> Toutes
                </button>
              </div>

              {reserves.length === 0 ? (
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontStyle: 'italic' }}>
                  Aucune réserve enregistrée.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {reserves.map(r => {
                    const sev    = SEV_CFG[r.severity ?? 'faible']
                    const isOpen = r.status === 'ouverte'
                    return (
                      <div key={r.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', padding: '0.6rem 0.75rem', background: 'var(--color-fond)', borderRadius: '0.55rem', borderLeft: `3px solid ${isOpen ? sev.color : '#22c55e'}` }}>
                        {r.photo_url && (
                          <img src={r.photo_url} alt="réserve"
                            style={{ width: '44px', height: '44px', objectFit: 'cover', borderRadius: '4px', flexShrink: 0, border: '1px solid var(--color-bordure)' }} />
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ margin: 0, fontWeight: 600, fontSize: '0.85rem', color: 'var(--color-texte)' }}>{r.title}</p>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.2rem', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase', color: sev.color, background: sev.bg, padding: '0.1rem 0.4rem', borderRadius: '3px' }}>
                              {sev.label}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: isOpen ? '#b45309' : '#16a34a' }}>
                              {isOpen ? 'Non levée' : `Levée${r.resolved_at ? ' le ' + new Date(r.resolved_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''}`}
                            </span>
                            <span style={{ fontSize: '0.7rem', color: 'var(--color-texte-doux)', marginLeft: 'auto' }}>
                              {new Date(r.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                            </span>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {traitees.length > 0 && ouvertes.length > 0 && (
                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.72rem', color: '#16a34a', fontWeight: 600 }}>
                      ✓ {traitees.length} réserve{traitees.length > 1 ? 's' : ''} levée{traitees.length > 1 ? 's' : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          )
        })()}

      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
