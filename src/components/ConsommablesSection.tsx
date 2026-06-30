import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { ConsommablePlanifie, ConsommableEcart, ConsommableReappro } from '@/types'
import { Package, Loader, CheckCircle, Plus, ChevronDown, ChevronUp } from 'lucide-react'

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

function computeVoyant(planned: number, consumed: number): Voyant {
  if (planned <= 0) return 'neutre'
  const ecart = ((consumed - planned) / planned) * 100
  if (ecart <= 0)  return 'vert'
  if (ecart <= 15) return 'orange'
  return 'rouge'
}

const VOYANT_CONFIG: Record<Voyant, { bg: string; color: string; label: string }> = {
  vert:   { bg: '#dcfce7', color: '#16a34a', label: '● Conforme'    },
  orange: { bg: '#fff7ed', color: '#ea580c', label: '● Attention'   },
  rouge:  { bg: '#fee2e2', color: '#dc2626', label: '● Dépassement' },
  neutre: { bg: '#f1f5f9', color: '#6b7f8f', label: '● —'           },
}

export default function ConsommablesSection({ worksiteId, operationId, canAddVariance = false }: Props) {
  const { user } = useAuth()
  const [planifies,  setPlanifies]  = useState<ConsommablePlanifie[]>([])
  const [ecarts,     setEcarts]     = useState<ConsommableEcart[]>([])
  const [reappros,   setReappros]   = useState<ConsommableReappro[]>([])
  const [loading,    setLoading]    = useState(true)

  /* Champs consommation */
  const [localVal,  setLocalVal]  = useState<Record<string, string>>({})
  const [saving,    setSaving]    = useState<Record<string, boolean>>({})
  const [saved,     setSaved]     = useState<Record<string, boolean>>({})

  /* Réapprovisionnement */
  const [showReappro,   setShowReappro]   = useState<string | null>(null)  /* kind ouvert */
  const [reapproQty,    setReapproQty]    = useState('')
  const [reapproNote,   setReapproNote]   = useState('')
  const [savingReappro, setSavingReappro] = useState(false)
  const [savedReappro,  setSavedReappro]  = useState(false)

  /* Historique */
  const [showHistory, setShowHistory] = useState<string | null>(null)

  async function load() {
    const [{ data: p }, { data: e }, reapproResult] = await Promise.all([
      supabase.from('consumables_planned').select('*').eq('worksite_id', worksiteId),
      supabase.from('consumables_variances').select('*').eq('worksite_id', worksiteId).order('at', { ascending: true }),
      supabase.from('consumables_reappros').select('*').eq('worksite_id', worksiteId).order('created_at', { ascending: true }),
    ])
    const pl = (p ?? []) as ConsommablePlanifie[]
    const ec = (e ?? []) as ConsommableEcart[]
    const re = (reapproResult.error ? [] : (reapproResult.data ?? [])) as ConsommableReappro[]

    setPlanifies(pl)
    setEcarts(ec)
    setReappros(re)

    setLocalVal({})
    setLoading(false)
  }

  useEffect(() => { load() }, [worksiteId])

  function kindData(kind: string) {
    const planned     = planifies.filter(p => p.kind === kind)
    const totalPl     = planned.reduce((s, p) => s + Number(p.qty_planned), 0)
    const unit        = planned[0]?.unit ?? ''
    const totalEc     = ecarts.filter(e => e.kind === kind).reduce((s, e) => s + Number(e.qty_extra), 0)
    const totalReappro = reappros.filter(r => r.kind === kind).reduce((s, r) => s + Number(r.qty), 0)
    const today       = new Date().toISOString().split('T')[0]
    const todayEc     = ecarts.filter(e => e.kind === kind && (e.at ?? '').startsWith(today)).reduce((s, e) => s + Number(e.qty_extra), 0)
    const consumed    = totalPl + totalEc                   /* ce qui a été utilisé */
    const disponible  = totalPl + totalReappro              /* initial + livraisons */
    const restant     = disponible - consumed
    const voyant      = computeVoyant(totalPl, consumed)    /* vs plan initial */
    const ecartPct    = totalPl > 0 ? Math.round(((consumed - totalPl) / totalPl) * 100) : 0
    return { planned, totalPl, unit, totalEc, totalReappro, todayEc, consumed, disponible, restant, voyant, ecartPct }
  }

  async function enregistrer(kind: 'abrasif' | 'petit' | 'epi') {
    if (!user) return
    const delta = parseFloat(localVal[kind] ?? '0')
    if (isNaN(delta) || delta === 0) return

    setSaving(s => ({ ...s, [kind]: true }))
    await supabase.from('consumables_variances').insert({
      worksite_id:  worksiteId,
      operation_id: operationId ?? null,
      kind,
      qty_extra:    delta,
      reason:       'Ajout consommation terrain',
      reported_by:  user.id,
    })
    setSaving(s => ({ ...s, [kind]: false }))
    setSaved(s => ({ ...s, [kind]: true }))
    setLocalVal(v => ({ ...v, [kind]: '' }))
    await load()
    setTimeout(() => setSaved(s => ({ ...s, [kind]: false })), 2000)
  }

  async function enregistrerReappro(kind: 'abrasif' | 'petit' | 'epi') {
    if (!user || !reapproQty) return
    const qty = parseFloat(reapproQty)
    if (isNaN(qty) || qty <= 0) return
    setSavingReappro(true)
    const unit = planifies.find(p => p.kind === kind)?.unit ?? ''
    await supabase.from('consumables_reappros').insert({
      worksite_id: worksiteId,
      kind,
      qty,
      unit,
      note:        reapproNote.trim() || null,
      reported_by: user.id,
    })
    setSavingReappro(false)
    setSavedReappro(true)
    setReapproQty(''); setReapproNote('')
    await load()
    setTimeout(() => { setSavedReappro(false); setShowReappro(null) }, 1500)
  }

  const kinds: Array<'abrasif' | 'petit' | 'epi'> = ['abrasif', 'petit', 'epi']

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
      <Loader size={22} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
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
        const vc          = VOYANT_CONFIG[d.voyant]
        const isSaving    = saving[kind]
        const isSaved     = saved[kind]
        const isReappro   = showReappro === kind
        const isHistory   = showHistory === kind

        /* Événements pour la timeline */
        const eventsReappro = reappros.filter(r => r.kind === kind)
        const eventsEcarts  = ecarts.filter(e => e.kind === kind)

        return (
          <div key={kind} style={{ background: 'var(--color-surface)', borderRadius: '0.85rem', border: `2px solid ${d.voyant === 'neutre' ? 'var(--color-bordure)' : vc.color + '40'}`, overflow: 'hidden' }}>

            {/* ── En-tête ── */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem 0.5rem' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{KIND_LABELS[kind]}</span>
              <span style={{ background: vc.bg, color: vc.color, borderRadius: '999px', padding: '0.2rem 0.75rem', fontSize: '0.75rem', fontWeight: 700 }}>
                {vc.label}
              </span>
            </div>

            {/* ── Articles planifiés ── */}
            <div style={{ padding: '0 1rem 0.5rem' }}>
              {d.planned.map(p => (
                <p key={p.id} style={{ margin: '0 0 0.1rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                  {p.label} — chargé : <strong>{p.qty_planned} {p.unit}</strong>
                </p>
              ))}
            </div>

            {/* ── Tableau stock ── */}
            <div style={{ margin: '0 1rem 0.75rem', background: 'var(--color-fond)', borderRadius: '0.6rem', overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', borderBottom: '1px solid var(--color-bordure)' }}>
                {[
                  { label: 'Disponible',  val: `${d.disponible} ${d.unit}`,  sub: d.totalReappro > 0 ? `+${d.totalReappro} réappro` : 'initial seul',   col: '#1e293b' },
                  { label: 'Consommé',    val: `${d.consumed} ${d.unit}`,    sub: d.ecartPct !== 0 ? `${d.ecartPct > 0 ? '+' : ''}${d.ecartPct}% vs plan` : 'dans le plan', col: vc.color },
                  { label: 'Restant',     val: `${Math.max(0, d.restant)} ${d.unit}`, sub: d.restant < 0 ? '⚠ déficit' : 'en conteneur',     col: d.restant < 0 ? '#dc2626' : '#16a34a' },
                ].map(item => (
                  <div key={item.label} style={{ textAlign: 'center', padding: '0.55rem 0.25rem', borderRight: '1px solid var(--color-bordure)' }}>
                    <p style={{ margin: 0, fontSize: '0.62rem', color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{item.label}</p>
                    <p style={{ margin: '0.1rem 0 0', fontWeight: 700, fontSize: '0.88rem', color: item.col }}>{item.val}</p>
                    <p style={{ margin: 0, fontSize: '0.62rem', color: 'var(--color-texte-doux)' }}>{item.sub}</p>
                  </div>
                ))}
              </div>

              {/* Barre de progression */}
              {d.disponible > 0 && (
                <div style={{ padding: '0.5rem 0.75rem 0.6rem' }}>
                  <div style={{ height: '7px', background: '#e5e7eb', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.min(100, (d.consumed / d.disponible) * 100)}%`,
                      background: vc.color,
                      borderRadius: '999px',
                      transition: 'width 0.4s',
                    }} />
                  </div>
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.7rem', color: 'var(--color-texte-doux)', textAlign: 'right' }}>
                    {Math.round((d.consumed / d.disponible) * 100)} % utilisé
                  </p>
                </div>
              )}
            </div>

            {/* ── Actions chef ── */}
            {canAddVariance && (
              <div style={{ padding: '0 1rem 0.85rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>

                {/* Ajout de consommation (delta) */}
                <div style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)', marginBottom: '0.1rem' }}>
                  Déjà consommé : <strong style={{ color: 'var(--color-texte)' }}>{d.consumed} {d.unit}</strong>
                  {d.todayEc > 0 && (
                    <span style={{ marginLeft: '0.6rem', color: 'var(--color-ydem-dark)', fontWeight: 700 }}>
                      · +{d.todayEc} {d.unit} aujourd'hui
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--color-texte)' }}>
                    Ajouter :
                  </label>
                  <input
                    type="number" step="any" min="0.1" placeholder="0"
                    value={localVal[kind] ?? ''}
                    onChange={e => setLocalVal(v => ({ ...v, [kind]: e.target.value }))}
                    className="input"
                    style={{ flex: 1, textAlign: 'center', fontWeight: 700 }}
                  />
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-texte-doux)', whiteSpace: 'nowrap' }}>{d.unit}</span>
                  <button
                    onClick={() => enregistrer(kind)}
                    disabled={isSaving || !(parseFloat(localVal[kind] ?? '') > 0)}
                    style={{
                      background: isSaved ? '#16a34a' : 'var(--color-ydem)',
                      color: '#fff', border: 'none', borderRadius: '0.55rem',
                      padding: '0.5rem 0.85rem', fontSize: '0.82rem', fontWeight: 700,
                      cursor: !(parseFloat(localVal[kind] ?? '') > 0) ? 'default' : 'pointer',
                      opacity: !(parseFloat(localVal[kind] ?? '') > 0) ? 0.5 : 1,
                      display: 'flex', alignItems: 'center', gap: '0.35rem',
                      whiteSpace: 'nowrap', flexShrink: 0,
                    }}
                  >
                    {isSaving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      : isSaved ? <><CheckCircle size={14} /> OK</>
                      : 'Enregistrer'}
                  </button>
                </div>

                {/* Bouton réapprovisionnement */}
                <button
                  onClick={() => { setShowReappro(isReappro ? null : kind); setReapproQty(''); setReapproNote('') }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                    background: isReappro ? '#1e293b' : '#f8fafc',
                    color: isReappro ? '#fff' : 'var(--color-texte)',
                    border: '1.5px solid var(--color-bordure)',
                    borderRadius: '0.55rem', padding: '0.5rem 0.85rem',
                    fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                    width: '100%', justifyContent: 'center',
                  }}
                >
                  <Plus size={15} />
                  Réapprovisionnement — nouvelle livraison
                </button>

                {/* Formulaire réappro */}
                {isReappro && (
                  <div style={{ background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: '0.65rem', padding: '0.75rem' }}>
                    <p style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', fontWeight: 700, color: '#14532d' }}>
                      Quantité reçue ({d.unit})
                    </p>
                    <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                      <input
                        type="number" min="0" step="any" placeholder="0"
                        value={reapproQty}
                        onChange={e => setReapproQty(e.target.value)}
                        className="input"
                        style={{ flex: 1, textAlign: 'center', fontWeight: 700 }}
                        autoFocus
                      />
                      <span style={{ fontSize: '0.85rem', color: 'var(--color-texte-doux)', alignSelf: 'center', whiteSpace: 'nowrap' }}>{d.unit}</span>
                    </div>
                    <input
                      type="text" placeholder="Note (ex: livraison fournisseur X)"
                      value={reapproNote}
                      onChange={e => setReapproNote(e.target.value)}
                      className="input"
                      style={{ width: '100%', marginBottom: '0.6rem', fontSize: '0.82rem' }}
                    />
                    <button
                      onClick={() => enregistrerReappro(kind)}
                      disabled={savingReappro || !reapproQty}
                      style={{
                        width: '100%', padding: '0.65rem', borderRadius: '0.55rem',
                        background: savedReappro ? '#16a34a' : '#16a34a',
                        color: '#fff', border: 'none', fontWeight: 700, fontSize: '0.85rem',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
                      }}
                    >
                      {savingReappro ? <Loader size={15} style={{ animation: 'spin 1s linear infinite' }} />
                        : savedReappro ? <><CheckCircle size={15} /> Enregistré</>
                        : 'Confirmer la livraison'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ── Historique (tous rôles) ── */}
            {(eventsReappro.length > 0 || eventsEcarts.length > 0) && (
              <div style={{ borderTop: '1px solid var(--color-bordure)' }}>
                <button
                  onClick={() => setShowHistory(isHistory ? null : kind)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.6rem 1rem', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.8rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}
                >
                  <span>Historique ({eventsReappro.length + eventsEcarts.length} événements)</span>
                  {isHistory ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </button>

                {isHistory && (
                  <div style={{ padding: '0 1rem 0.85rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>

                    {/* Chargement initial */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem 0.6rem', background: '#eff6ff', borderRadius: '0.5rem', borderLeft: '3px solid #3b82f6' }}>
                      <Package size={13} color="#3b82f6" style={{ flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: '0.78rem', color: '#1e3a5f' }}>Chargement initial</span>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1d4ed8' }}>+{d.totalPl} {d.unit}</span>
                    </div>

                    {/* Réappros et mises à jour mélangés par date */}
                    {[
                      ...eventsReappro.map(r => ({ date: r.created_at, type: 'reappro' as const, qty: r.qty, note: r.note, unit: r.unit || d.unit })),
                      ...eventsEcarts.map(e => ({ date: e.at, type: 'ecart' as const, qty: e.qty_extra, note: e.reason, unit: d.unit })),
                    ]
                      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                      .map((ev, i) => {
                        const dateStr = new Date(ev.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                        if (ev.type === 'reappro') {
                          return (
                            <div key={`r-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem 0.6rem', background: '#f0fdf4', borderRadius: '0.5rem', borderLeft: '3px solid #16a34a' }}>
                              <Plus size={13} color="#16a34a" style={{ flexShrink: 0 }} />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ margin: 0, fontSize: '0.78rem', color: '#14532d', fontWeight: 600 }}>Réapprovisionnement</p>
                                {ev.note && <p style={{ margin: 0, fontSize: '0.72rem', color: '#166534' }}>{ev.note}</p>}
                                <p style={{ margin: 0, fontSize: '0.7rem', color: '#4ade80' }}>{dateStr}</p>
                              </div>
                              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#16a34a', whiteSpace: 'nowrap' }}>+{ev.qty} {ev.unit}</span>
                            </div>
                          )
                        }
                        /* Mise à jour consommation */
                        const sign = ev.qty > 0 ? '+' : ''
                        return (
                          <div key={`e-${i}`} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.4rem 0.6rem', background: 'var(--color-fond)', borderRadius: '0.5rem', borderLeft: '3px solid var(--color-bordure)' }}>
                            <Package size={13} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte)' }}>Consommation mise à jour</p>
                              <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>{dateStr}</p>
                            </div>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: ev.qty > 0 ? '#ea580c' : '#16a34a', whiteSpace: 'nowrap' }}>
                              {sign}{ev.qty} {ev.unit}
                            </span>
                          </div>
                        )
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
