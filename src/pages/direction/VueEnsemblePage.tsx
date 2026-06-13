import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import type { Worksite } from '@/types'
import { Plus, Loader, ChevronRight, Clock, CheckCircle } from 'lucide-react'

/* ── helpers ── */
function computeActualHours(entries: { clock_in: string; clock_out: string | null; pause_min: number | null }[]): number {
  return entries
    .filter(e => e.clock_out)
    .reduce((sum, e) => {
      const t1 = new Date(e.clock_in).getTime()
      const t2 = new Date(e.clock_out as string).getTime()
      if (isNaN(t1) || isNaN(t2) || t2 <= t1) return sum
      return sum + Math.max(0, (t2 - t1) / 3600000 - (e.pause_min ?? 0) / 60)
    }, 0)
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
interface WorksiteKPI extends Worksite {
  nbTerminees:   number
  nbTotal:       number
  totalPlanned:  number
  totalActual:   number
}

/* ── page ── */
export default function VueEnsemblePage() {
  const navigate = useNavigate()
  const [chantiers, setChantiers] = useState<WorksiteKPI[]>([])
  const [loading,   setLoading]   = useState(true)

  useEffect(() => {
    async function load() {
      const { data: ws } = await supabase
        .from('worksites')
        .select('*')
        .order('created_at', { ascending: false })

      if (!ws || ws.length === 0) { setLoading(false); return }

      const wsIds = ws.map(w => w.id)

      /* Une seule requête par type — bien plus rapide que N requêtes */
      const [{ data: allOps }, { data: allTe }] = await Promise.all([
        supabase
          .from('operations')
          .select('worksite_id, status, planned_hours')
          .in('worksite_id', wsIds),
        supabase
          .from('timeentries')
          .select('worksite_id, clock_in, clock_out, pause_min')
          .in('worksite_id', wsIds),
      ])

      const opsByWs = groupBy(allOps ?? [], 'worksite_id')
      const tesByWs = groupBy(allTe  ?? [], 'worksite_id')

      const enrichis: WorksiteKPI[] = ws.map(w => {
        const ops  = opsByWs[w.id] ?? []
        const tes  = tesByWs[w.id] ?? []
        return {
          ...w,
          nbTerminees:  ops.filter(o => o.status === 'terminee').length,
          nbTotal:      ops.length,
          totalPlanned: ops.reduce((s: number, o: any) => s + (Number(o.planned_hours) || 0), 0),
          totalActual:  computeActualHours(tes as any),
        } as WorksiteKPI
      })

      setChantiers(enrichis)
      setLoading(false)
    }
    load()
  }, [])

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
          {chantiers.map(c => {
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
              </button>
            )
          })}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
