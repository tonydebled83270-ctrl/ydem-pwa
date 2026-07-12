import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type OperationType } from '@/types'
import type { Worksite } from '@/types'
import { Plus, Loader, ChevronRight, Clock, CheckCircle, Package, AlertTriangle } from 'lucide-react'

/* ── helpers ── */
function computeActualHours(entries: { clock_in: string; clock_out: string | null; pause_min: number | null }[]): number {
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

function groupBy<T>(arr: T[], key: keyof T): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const item of arr) {
    const k = String(item[key])
    if (!out[k]) out[k] = []
    out[k].push(item)
  }
  return out
}

type Voyant = 'vert' | 'orange' | 'rouge' | 'neutre'

function heuresVoyant(planned: number, actual: number): Voyant {
  if (planned <= 0) return 'neutre'
  const ecart = ((actual - planned) / planned) * 100
  if (ecart <= 0)  return 'vert'
  if (ecart <= 15) return 'orange'
  return 'rouge'
}

function consommablesVoyant(planned: number, extra: number): Voyant {
  if (planned <= 0) return 'neutre'
  const ratio = extra / planned
  if (ratio <= 0)    return 'vert'
  if (ratio <= 0.15) return 'orange'
  return 'rouge'
}

const VOYANT_CFG: Record<Voyant, { dot: string; bg: string; label: string }> = {
  vert:   { dot: '#16a34a', bg: '#dcfce7', label: 'Dans les temps' },
  orange: { dot: '#ea580c', bg: '#fff7ed', label: 'Léger dépassement' },
  rouge:  { dot: '#dc2626', bg: '#fee2e2', label: 'Dépassement' },
  neutre: { dot: '#94a3b8', bg: '#f1f5f9', label: 'Pas de prévu' },
}

const STATUS_LABELS: Record<string, string> = {
  preparation: 'Préparation',
  en_cours:    'En cours',
  termine:     'Terminé',
}

const STATUS_COLORS: Record<string, { bg: string; color: string }> = {
  preparation: { bg: '#f1f5f9', color: '#6b7f8f' },
  en_cours:    { bg: '#e8f4fc', color: '#1e7aad' },
  termine:     { bg: '#dcfce7', color: '#16a34a' },
}

/* ── types ── */
interface OpOverrun { label: string; ecart: number; pct: number }

interface WorksiteKPI extends Worksite {
  nbTerminees:        number
  nbTotal:            number
  totalPlanned:       number
  totalActual:        number
  consomVoyant:       Voyant
  worstOverruns:      OpOverrun[]
  nbReservesCrit:     number
  blocageActif:       boolean
}

/* ── page ── */
export default function VueEnsemblePage() {
  const navigate = useNavigate()
  const [chantiers, setChantiers] = useState<WorksiteKPI[]>([])
  const [loading,   setLoading]   = useState(true)
  const [filtre,    setFiltre]    = useState<'tous' | 'en_cours' | 'termine'>('tous')

  const load = useCallback(async () => {
      const { data: ws } = await supabase
        .from('worksites')
        .select('id,name,client,location,status,created_at')
        .order('created_at', { ascending: false })
        .limit(100)

      if (!ws || ws.length === 0) { setLoading(false); return }

      const wsIds = ws.map(w => w.id)

      /* Une seule requête par type — bien plus rapide que N requêtes */
      const [{ data: allOps }, { data: allTe }, { data: allConsPlanned }, { data: allConsVar }, { data: allResCrit }, { data: allBlocages }] = await Promise.all([
        supabase
          .from('operations')
          .select('id, worksite_id, type, status, planned_hours, custom_label')
          .in('worksite_id', wsIds),
        supabase
          .from('timeentries')
          .select('worksite_id, operation_id, clock_in, clock_out, pause_min')
          .in('worksite_id', wsIds),
        supabase
          .from('consumables_planned')
          .select('worksite_id, qty_planned')
          .in('worksite_id', wsIds),
        supabase
          .from('consumables_variances')
          .select('worksite_id, qty_extra')
          .in('worksite_id', wsIds),
        supabase
          .from('reserves')
          .select('worksite_id')
          .in('worksite_id', wsIds)
          .eq('status', 'ouverte')
          .eq('severity', 'critique'),
        supabase
          .from('blocages')
          .select('worksite_id')
          .in('worksite_id', wsIds)
          .is('resolved_at', null),
      ])

      const opsByWs         = groupBy(allOps         ?? [], 'worksite_id')
      const tesByWs         = groupBy(allTe          ?? [], 'worksite_id')
      const consPlannedByWs = groupBy(allConsPlanned ?? [], 'worksite_id')
      const consVarByWs     = groupBy(allConsVar     ?? [], 'worksite_id')
      const resCritByWs     = groupBy(allResCrit     ?? [], 'worksite_id')
      const blocagesByWs    = groupBy(allBlocages    ?? [], 'worksite_id')

      const enrichis: WorksiteKPI[] = ws.map(w => {
        const ops         = opsByWs[w.id]         ?? []
        const tes         = tesByWs[w.id]          ?? []
        const consPlanned = consPlannedByWs[w.id]  ?? []
        const consVar     = consVarByWs[w.id]      ?? []
        const totalConsP  = consPlanned.reduce((s: number, c: any) => s + (Number(c.qty_planned) || 0), 0)
        const totalConsE  = consVar.reduce((s: number, c: any)     => s + (Number(c.qty_extra)   || 0), 0)

        /* Dépassements par étape */
        const tesByOp = groupBy(tes as any[], 'operation_id')
        const worstOverruns: OpOverrun[] = ops
          .filter((o: any) => Number(o.planned_hours) > 0)
          .map((o: any) => {
            const actual  = computeActualHours(tesByOp[o.id] ?? [])
            const planned = Number(o.planned_hours)
            if (actual <= planned) return null
            const ecart = Math.round((actual - planned) * 10) / 10
            const pct   = Math.round(((actual - planned) / planned) * 100)
            return { label: o.custom_label ?? OPERATION_LABELS[o.type as OperationType] ?? o.type, ecart, pct }
          })
          .filter((x): x is OpOverrun => x !== null)
          .sort((a, b) => b.pct - a.pct)

        return {
          ...w,
          nbTerminees:    ops.filter(o => o.status === 'terminee').length,
          nbTotal:        ops.length,
          totalPlanned:   ops.reduce((s: number, o: any) => s + (Number(o.planned_hours) || 0), 0),
          totalActual:    computeActualHours(tes as any),
          consomVoyant:   consommablesVoyant(totalConsP, totalConsE),
          worstOverruns,
          nbReservesCrit: (resCritByWs[w.id] ?? []).length,
          blocageActif:   (blocagesByWs[w.id] ?? []).length > 0,
        } as WorksiteKPI
      })

      setChantiers(enrichis)
      setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  /* Compteurs globaux */
  const nbEnCours   = chantiers.filter(c => c.status === 'en_cours').length
  const nbEnRetard  = chantiers.filter(c => c.status === 'en_cours' && heuresVoyant(c.totalPlanned, c.totalActual) === 'rouge').length
  const nbAttention = chantiers.filter(c => c.status === 'en_cours' && heuresVoyant(c.totalPlanned, c.totalActual) === 'orange').length

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Chantiers</h1>
        <button
          className="btn btn-primary"
          style={{ minHeight: '2.5rem', padding: '0.5rem 1rem', fontSize: '0.9rem', gap: '0.35rem' }}
          onClick={() => navigate('/direction/nouveau-chantier')}
        >
          <Plus size={17} /> Nouveau
        </button>
      </div>

      {/* Blocages actifs */}
      {!loading && chantiers.some(c => c.blocageActif && c.status !== 'termine') && (
        <div style={{ background: '#fee2e2', border: '2px solid #dc2626', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <AlertTriangle size={18} color="#dc2626" />
            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#7f1d1d' }}>
              {chantiers.filter(c => c.blocageActif && c.status !== 'termine').length} blocage{chantiers.filter(c => c.blocageActif && c.status !== 'termine').length > 1 ? 's' : ''} actif{chantiers.filter(c => c.blocageActif && c.status !== 'termine').length > 1 ? 's' : ''}
            </span>
          </div>
          {chantiers.filter(c => c.blocageActif && c.status !== 'termine').map(c => (
            <button key={c.id} onClick={() => navigate(`/direction/chantier/${c.id}`)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'rgba(255,255,255,0.6)', border: 'none', borderRadius: '0.5rem', padding: '0.5rem 0.75rem', width: '100%', cursor: 'pointer', textAlign: 'left', marginBottom: '0.35rem', boxSizing: 'border-box' }}>
              <span style={{ flex: 1, fontWeight: 600, fontSize: '0.85rem', color: '#7f1d1d' }}>{c.name}</span>
              <ChevronRight size={14} color="#dc2626" />
            </button>
          ))}
        </div>
      )}

      {/* KPI globaux */}
      {!loading && chantiers.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '1rem' }}>
          <div className="card" style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#1e7aad' }}>{nbEnCours}</p>
            <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>En cours</p>
          </div>
          <div className="card" style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: nbAttention > 0 ? '#ea580c' : 'var(--color-texte-doux)' }}>{nbAttention}</p>
            <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>Attention</p>
          </div>
          <div className="card" style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 700, color: nbEnRetard > 0 ? '#dc2626' : 'var(--color-texte-doux)' }}>{nbEnRetard}</p>
            <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>Dépassement</p>
          </div>
        </div>
      )}

      {/* Filtre statut */}
      {!loading && chantiers.length > 0 && (
        <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.75rem' }}>
          {(['tous', 'en_cours', 'termine'] as const).map(f => {
            const count = f === 'tous' ? chantiers.length : chantiers.filter(c => c.status === f).length
            const active = filtre === f
            return (
              <button key={f} onClick={() => setFiltre(f)}
                style={{
                  flex: 1, padding: '0.5rem 0.25rem', border: '1.5px solid',
                  borderRadius: '0.5rem', fontSize: '0.78rem', fontWeight: active ? 700 : 500,
                  background: active ? 'var(--color-ydem)' : 'var(--color-surface)',
                  color: active ? '#fff' : 'var(--color-texte-doux)',
                  borderColor: active ? 'var(--color-ydem)' : 'var(--color-bordure)',
                  cursor: 'pointer', lineHeight: 1.3,
                }}>
                {f === 'tous' ? 'Tous' : f === 'en_cours' ? 'En cours' : 'Terminés'}
                <span style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: active ? '#fff' : 'var(--color-texte)' }}>
                  {count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
          <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      ) : chantiers.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 500 }}>Aucun chantier pour l'instant.</p>
          <button className="btn btn-primary btn-lg" onClick={() => navigate('/direction/nouveau-chantier')}>
            <Plus size={18} /> Créer le premier chantier
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {chantiers.filter(c => filtre === 'tous' || c.status === filtre).map(c => {
            const pct    = c.nbTotal > 0 ? Math.round((c.nbTerminees / c.nbTotal) * 100) : 0
            const vc     = VOYANT_CFG[heuresVoyant(c.totalPlanned, c.totalActual)]
            const sc     = STATUS_COLORS[c.status] ?? STATUS_COLORS.preparation
            const hasH   = c.totalPlanned > 0
            const ecartH = Math.round((c.totalActual - c.totalPlanned) * 10) / 10

            return (
              <button
                key={c.id}
                className="card"
                onClick={() => navigate(`/direction/chantier/${c.id}`)}
                style={{ textAlign: 'left', cursor: 'pointer', width: '100%', border: '1px solid var(--color-bordure)', padding: '0.85rem' }}
              >
                {/* Ligne 1 : nom + statut + chevron */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.25rem' }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', flex: 1, lineHeight: 1.3 }}>{c.name}</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
                    <span style={{ background: sc.bg, color: sc.color, borderRadius: '999px', padding: '0.15rem 0.6rem', fontSize: '0.72rem', fontWeight: 700 }}>
                      {STATUS_LABELS[c.status]}
                    </span>
                    <ChevronRight size={17} color="var(--color-texte-doux)" />
                  </div>
                </div>

                {/* Ligne 2 : client · lieu */}
                <p style={{ margin: '0 0 0.65rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                  {c.client} · {c.location}
                </p>

                {/* Séparateur */}
                <div style={{ borderTop: '1px solid var(--color-bordure)', marginBottom: '0.65rem' }} />

                {/* KPI heures */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <Clock size={13} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
                  {hasH ? (
                    <>
                      <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                        {Math.round(c.totalActual * 10) / 10} h réalisées
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                        / {c.totalPlanned} h prévues
                      </span>
                      <span style={{
                        marginLeft: 'auto',
                        background: vc.bg, color: vc.dot,
                        borderRadius: '999px', padding: '0.1rem 0.55rem',
                        fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap'
                      }}>
                        {ecartH === 0 ? 'Dans les temps' : ecartH > 0 ? `+${ecartH} h` : `${ecartH} h`}
                      </span>
                    </>
                  ) : (
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)', fontStyle: 'italic' }}>
                      {Math.round(c.totalActual * 10) / 10 > 0
                        ? `${Math.round(c.totalActual * 10) / 10} h réalisées — pas de prévu renseigné`
                        : 'Aucune heure prévue renseignée'}
                    </span>
                  )}
                </div>

                {/* Étapes en dépassement */}
                {c.worstOverruns.length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '0.68rem', color: '#92400e', flexShrink: 0 }}>⚠</span>
                    {c.worstOverruns.slice(0, 3).map(o => (
                      <span key={o.label} style={{
                        fontSize: '0.68rem', fontWeight: 700, whiteSpace: 'nowrap',
                        color: o.pct > 15 ? '#dc2626' : '#ea580c',
                        background: o.pct > 15 ? '#fee2e2' : '#fff7ed',
                        padding: '0.1rem 0.45rem', borderRadius: '3px',
                      }}>
                        {o.label} +{o.ecart}h
                      </span>
                    ))}
                    {c.worstOverruns.length > 3 && (
                      <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>+{c.worstOverruns.length - 3}</span>
                    )}
                  </div>
                )}

                {/* Barre progression opérations */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <CheckCircle size={13} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1, height: '5px', background: '#e5e7eb', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: pct === 100 ? '#16a34a' : '#3FA0D6', borderRadius: '999px', transition: 'width 0.3s' }} />
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--color-texte-doux)', whiteSpace: 'nowrap' }}>
                    {c.nbTerminees}/{c.nbTotal} étapes
                  </span>
                </div>

                {/* Voyant consommables */}
                {c.consomVoyant !== 'neutre' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.4rem' }}>
                    <Package size={13} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)', flex: 1 }}>Consommables</span>
                    <span style={{
                      background: VOYANT_CFG[c.consomVoyant].bg,
                      color: VOYANT_CFG[c.consomVoyant].dot,
                      borderRadius: '999px', padding: '0.1rem 0.55rem',
                      fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap',
                    }}>
                      {c.consomVoyant === 'vert' ? 'Dans les temps' : c.consomVoyant === 'orange' ? 'Léger écart' : 'Dépassement'}
                    </span>
                  </div>
                )}

                {/* Réserves critiques */}
                {c.nbReservesCrit > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.4rem' }}>
                    <AlertTriangle size={13} color="#dc2626" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)', flex: 1 }}>Réserves critiques</span>
                    <span style={{ background: '#fee2e2', color: '#dc2626', borderRadius: '999px', padding: '0.1rem 0.55rem', fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {c.nbReservesCrit} ouverte{c.nbReservesCrit > 1 ? 's' : ''}
                    </span>
                  </div>
                )}

                {/* Blocage actif */}
                {c.blocageActif && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.4rem', padding: '0.35rem 0.65rem', background: '#fee2e2', borderRadius: '0.45rem', border: '1px solid #fca5a5' }}>
                    <AlertTriangle size={13} color="#dc2626" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#dc2626' }}>Blocage chantier actif</span>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
