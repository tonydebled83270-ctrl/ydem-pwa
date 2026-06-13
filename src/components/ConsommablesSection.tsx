import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { ConsommablePlanifie, ConsommableEcart } from '@/types'
import { Package, Loader, CheckCircle } from 'lucide-react'

const KIND_LABELS: Record<string, string> = {
  abrasif: 'Abrasif',
  petit:   'Petit consommable',
  epi:     'EPI jetables',
}

interface Props {
  worksiteId: string
  operationId?: string | null
  canAddVariance?: boolean
}

type Voyant = 'vert' | 'orange' | 'rouge' | 'neutre'

function computeVoyant(planned: number, realized: number): Voyant {
  if (planned <= 0) return 'neutre'
  const ecart = ((realized - planned) / planned) * 100
  if (ecart <= 0)  return 'vert'
  if (ecart <= 15) return 'orange'
  return 'rouge'
}

const VOYANT_CONFIG: Record<Voyant, { bg: string; color: string; label: string }> = {
  vert:   { bg: '#dcfce7', color: '#16a34a', label: '● VERT' },
  orange: { bg: '#fff7ed', color: '#ea580c', label: '● ORANGE' },
  rouge:  { bg: '#fee2e2', color: '#dc2626', label: '● ROUGE' },
  neutre: { bg: '#f1f5f9', color: '#6b7f8f', label: '● —' },
}

export default function ConsommablesSection({ worksiteId, operationId, canAddVariance = false }: Props) {
  const { user } = useAuth()
  const [planifies, setPlanifies] = useState<ConsommablePlanifie[]>([])
  const [ecarts,    setEcarts]    = useState<ConsommableEcart[]>([])
  const [loading,   setLoading]   = useState(true)

  /* Valeurs locales éditées par le chef : clé = kind */
  const [localVal, setLocalVal] = useState<Record<string, string>>({})
  const [saving,   setSaving]   = useState<Record<string, boolean>>({})
  const [saved,    setSaved]    = useState<Record<string, boolean>>({})

  async function load() {
    const [{ data: p }, { data: e }] = await Promise.all([
      supabase.from('consumables_planned').select('*').eq('worksite_id', worksiteId),
      supabase.from('consumables_variances').select('*').eq('worksite_id', worksiteId),
    ])
    const pl = (p ?? []) as ConsommablePlanifie[]
    const ec = (e ?? []) as ConsommableEcart[]
    setPlanifies(pl)
    setEcarts(ec)

    /* Pré-remplit les champs avec les valeurs réalisées actuelles */
    const init: Record<string, string> = {}
    const kinds = ['abrasif', 'petit', 'epi'] as const
    for (const kind of kinds) {
      const totalPl = pl.filter(x => x.kind === kind).reduce((s, x) => s + Number(x.qty_planned), 0)
      const totalEc = ec.filter(x => x.kind === kind).reduce((s, x) => s + Number(x.qty_extra), 0)
      const realized = totalPl + totalEc
      if (totalPl > 0) init[kind] = String(realized)
    }
    setLocalVal(init)
    setLoading(false)
  }

  useEffect(() => { load() }, [worksiteId])

  async function enregistrer(kind: 'abrasif' | 'petit' | 'epi') {
    if (!user) return
    const newVal = parseFloat(localVal[kind] ?? '0')
    if (isNaN(newVal) || newVal < 0) return

    const totalPl      = planifies.filter(x => x.kind === kind).reduce((s, x) => s + Number(x.qty_planned), 0)
    const currentTotal = totalPl + ecarts.filter(x => x.kind === kind).reduce((s, x) => s + Number(x.qty_extra), 0)
    const delta        = newVal - currentTotal

    if (delta === 0) return  /* rien de changé */

    setSaving(s => ({ ...s, [kind]: true }))
    await supabase.from('consumables_variances').insert({
      worksite_id:  worksiteId,
      operation_id: operationId ?? null,
      kind,
      qty_extra:    delta,
      reason:       'Saisie consommation réelle',
      reported_by:  user.id,
    })
    setSaving(s => ({ ...s, [kind]: false }))
    setSaved(s => ({ ...s, [kind]: true }))
    await load()
    setTimeout(() => setSaved(s => ({ ...s, [kind]: false })), 2000)
  }

  const kinds: Array<'abrasif' | 'petit' | 'epi'> = ['abrasif', 'petit', 'epi']

  function kindData(kind: string) {
    const planned  = planifies.filter(p => p.kind === kind)
    const totalPl  = planned.reduce((s, p) => s + Number(p.qty_planned), 0)
    const unit     = planned[0]?.unit ?? ''
    const totalEc  = ecarts.filter(e => e.kind === kind).reduce((s, e) => s + Number(e.qty_extra), 0)
    const realized = totalPl + totalEc
    const voyant   = computeVoyant(totalPl, realized)
    const ecartPct = totalPl > 0 ? Math.round((totalEc / totalPl) * 100) : 0
    return { planned, totalPl, unit, totalEc, realized, voyant, ecartPct }
  }

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
      <Loader size={22} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  if (planifies.length === 0) return (
    <div style={{ padding: '0.75rem', background: '#f1f5f9', borderRadius: '0.65rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
      <Package size={16} />
      Aucun prévisionnel consommable défini pour ce chantier.
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {kinds.map(kind => {
        const d  = kindData(kind)
        if (d.planned.length === 0) return null
        const vc = VOYANT_CONFIG[d.voyant]
        const isSaving = saving[kind]
        const isSaved  = saved[kind]

        return (
          <div key={kind} style={{ background: 'var(--color-surface)', borderRadius: '0.85rem', padding: '1rem', border: `2px solid ${d.voyant === 'neutre' ? 'var(--color-bordure)' : vc.color + '40'}` }}>

            {/* En-tête catégorie + voyant */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{KIND_LABELS[kind]}</span>
              <span style={{ background: vc.bg, color: vc.color, borderRadius: '999px', padding: '0.2rem 0.75rem', fontSize: '0.75rem', fontWeight: 700 }}>
                {vc.label}
              </span>
            </div>

            {/* Articles planifiés */}
            {d.planned.map(p => (
              <p key={p.id} style={{ margin: '0 0 0.15rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
                {p.label} — prévu : <strong>{p.qty_planned} {p.unit}</strong>
              </p>
            ))}

            {/* Barre prévisionnel vs réel */}
            {d.totalPl > 0 && (
              <div style={{ margin: '0.65rem 0 0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.3rem', color: 'var(--color-texte-doux)' }}>
                  <span>0</span>
                  <span style={{ color: vc.color, fontWeight: 700 }}>
                    Réalisé : {d.realized} {d.unit}
                    {d.totalEc !== 0 && (
                      <span style={{ marginLeft: '0.4rem', fontWeight: 400 }}>
                        ({d.ecartPct > 0 ? '+' : ''}{d.ecartPct}%)
                      </span>
                    )}
                  </span>
                  <span>Prévu {d.totalPl}</span>
                </div>
                <div style={{ height: '8px', background: '#e5e7eb', borderRadius: '999px', overflow: 'hidden', position: 'relative' }}>
                  {/* Barre prévu (blanc) */}
                  <div style={{ position: 'absolute', inset: 0, background: '#e5e7eb' }} />
                  {/* Barre réalisé */}
                  <div style={{
                    height: '100%',
                    width: `${Math.min(100, d.totalPl > 0 ? (d.realized / d.totalPl) * 100 : 0)}%`,
                    background: vc.color,
                    borderRadius: '999px',
                    transition: 'width 0.4s',
                  }} />
                </div>
              </div>
            )}

            {/* Champ consommation réelle (chef seulement) */}
            {canAddVariance && d.totalPl > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--color-texte)' }}>
                  Consommé :
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={localVal[kind] ?? ''}
                  onChange={e => setLocalVal(v => ({ ...v, [kind]: e.target.value }))}
                  className="input"
                  style={{ flex: 1, textAlign: 'center', fontWeight: 700 }}
                />
                <span style={{ fontSize: '0.82rem', color: 'var(--color-texte-doux)', whiteSpace: 'nowrap' }}>
                  {d.unit}
                </span>
                <button
                  onClick={() => enregistrer(kind)}
                  disabled={isSaving || localVal[kind] === String(d.realized)}
                  style={{
                    background: isSaved ? '#16a34a' : 'var(--color-ydem)',
                    color: '#fff', border: 'none', borderRadius: '0.55rem',
                    padding: '0.5rem 0.85rem', fontSize: '0.82rem', fontWeight: 700,
                    cursor: localVal[kind] === String(d.realized) ? 'default' : 'pointer',
                    opacity: localVal[kind] === String(d.realized) ? 0.5 : 1,
                    display: 'flex', alignItems: 'center', gap: '0.35rem',
                    whiteSpace: 'nowrap', flexShrink: 0,
                  }}
                >
                  {isSaving
                    ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                    : isSaved
                    ? <><CheckCircle size={14} /> OK</>
                    : 'Enregistrer'}
                </button>
              </div>
            )}
          </div>
        )
      })}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
