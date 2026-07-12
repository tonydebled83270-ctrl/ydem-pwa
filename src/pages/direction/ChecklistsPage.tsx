import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import type { ChecklistInstance } from '@/types'
import {
  ClipboardList, CheckCircle, AlertTriangle, Loader,
  Calendar, HardHat, Shield, ChevronDown, ChevronUp,
} from 'lucide-react'

interface Inst extends ChecklistInstance {
  worksite_name: string
  checker_name: string
  verifier_name: string
}

type Tab = 'matin' | 'fin'

function pct(inst: ChecklistInstance): number {
  const vals = Object.values(inst.checked_items ?? {})
  if (!vals.length) return 0
  return Math.round(100 * vals.filter(Boolean).length / vals.length)
}

function dateLabel(d: string | null): string {
  if (!d) return '—'
  return new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}

export default function ChecklistsPage() {
  const [instances, setInstances] = useState<Inst[]>([])
  const [loading,   setLoading]   = useState(true)
  const [tab,       setTab]       = useState<Tab>('matin')
  const [expanded,  setExpanded]  = useState<Set<string>>(new Set())

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const since = new Date(Date.now() - 14 * 86_400_000).toISOString()

    const [{ data: inst }, { data: ws }, { data: users }] = await Promise.all([
      supabase.from('checklist_instances').select('id,worksite_id,date,template_id,checked_items,checked_by,verified_by_chef,created_at').gte('created_at', since).order('created_at', { ascending: false }).limit(100),
      supabase.from('worksites').select('id, name'),
      supabase.from('users').select('id, name').in('role', ['operator', 'chef', 'admin']),
    ])

    const wsMap:   Record<string, string> = Object.fromEntries((ws    ?? []).map(w => [w.id, w.name]))
    const userMap: Record<string, string> = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))

    setInstances(
      (inst ?? []).map(i => ({
        ...i,
        worksite_name: wsMap[i.worksite_id ?? ''] ?? 'Chantier inconnu',
        checker_name:  userMap[i.checked_by ?? ''] ?? '—',
        verifier_name: userMap[i.verified_by_chef ?? ''] ?? '',
      }))
    )
    setLoading(false)
  }

  const matin = instances.filter(i => !i.operation_id)
  const fin   = instances.filter(i =>  !!i.operation_id)
  const liste = tab === 'matin' ? matin : fin

  function toggleExpand(id: string) {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  return (
    <div style={{ paddingBottom: '2rem' }}>

      {/* En-tête */}
      <div style={{ marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0 0 0.2rem' }}>Suivi des checklists</h1>
        <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
          14 derniers jours · {instances.length} instance(s) enregistrée(s)
        </p>
      </div>

      {/* Onglets */}
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '1rem' }}>
        {([
          { id: 'matin', label: `Début journée (${matin.length})` },
          { id: 'fin',   label: `Fin d'opération (${fin.length})` },
        ] as { id: Tab; label: string }[]).map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding: '0.4rem 0.9rem', borderRadius: '999px', border: '1.5px solid', borderColor: tab === t.id ? 'var(--color-ydem)' : 'var(--color-bordure)', background: tab === t.id ? 'var(--color-ydem-light)' : 'var(--color-fond)', color: tab === t.id ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)', fontSize: '0.8rem', fontWeight: tab === t.id ? 700 : 400, cursor: 'pointer' }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Contenu */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : liste.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--color-texte-doux)' }}>
          <ClipboardList size={32} style={{ display: 'block', margin: '0 auto 0.6rem', opacity: 0.25 }} />
          <p style={{ margin: 0, fontSize: '0.88rem' }}>Aucune checklist enregistrée ces 14 derniers jours.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {liste.map(inst => {
            const p = pct(inst)
            const verified    = !!inst.verified_by_chef
            const isOpen      = expanded.has(inst.id)
            const totalItems  = Object.keys(inst.checked_items ?? {}).length
            const checkedCnt  = Object.values(inst.checked_items ?? {}).filter(Boolean).length
            const barColor    = p === 100 ? '#16a34a' : p >= 50 ? 'var(--color-ydem)' : '#f59e0b'

            return (
              <div key={inst.id} className="card" style={{ padding: '0.75rem 1rem' }}>

                {/* Ligne principale */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <div style={{ flexShrink: 0 }}>
                    {p === 100
                      ? <CheckCircle size={20} color="#16a34a" />
                      : <AlertTriangle size={20} color="#f59e0b" />
                    }
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {inst.worksite_name}
                      </span>
                      {verified && (
                        <span style={{ fontSize: '0.6rem', background: '#dcfce7', color: '#16a34a', border: '1px solid #86efac', borderRadius: '3px', padding: '0.05rem 0.35rem', fontWeight: 700, flexShrink: 0 }}>
                          Vérifié chef
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.15rem', flexWrap: 'wrap' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>
                        <Calendar size={11} /> {dateLabel(inst.date ?? inst.created_at)}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>
                        <HardHat size={11} /> {inst.checker_name}
                      </span>
                      {verified && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.72rem', color: '#16a34a' }}>
                          <Shield size={11} /> {inst.verifier_name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, color: barColor }}>
                      {checkedCnt}/{totalItems}
                    </span>
                    <button onClick={() => toggleExpand(inst.id)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem', lineHeight: 0 }}>
                      {isOpen
                        ? <ChevronUp   size={16} color="var(--color-texte-doux)" />
                        : <ChevronDown size={16} color="var(--color-texte-doux)" />
                      }
                    </button>
                  </div>
                </div>

                {/* Barre de progression */}
                <div style={{ marginTop: '0.55rem', height: '5px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${p}%`, background: barColor, borderRadius: '999px', transition: 'width 0.3s' }} />
                </div>

                {/* Détail des points (expand) */}
                {isOpen && (
                  <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    {Object.entries(inst.checked_items ?? {}).map(([label, checked]) => (
                      <div key={label} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
                        <div style={{ width: '16px', height: '16px', borderRadius: '4px', background: checked ? '#dcfce7' : '#fee2e2', border: `1.5px solid ${checked ? '#86efac' : '#fca5a5'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: '0.1rem' }}>
                          {checked && <CheckCircle size={10} color="#16a34a" />}
                        </div>
                        <span style={{ fontSize: '0.78rem', color: checked ? 'var(--color-texte)' : '#dc2626', lineHeight: 1.4 }}>
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
