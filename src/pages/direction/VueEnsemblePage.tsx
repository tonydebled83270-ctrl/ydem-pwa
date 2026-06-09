import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import type { Worksite } from '@/types'
import { Plus, Loader } from 'lucide-react'

const STATUS_LABELS: Record<string, string> = {
  preparation: 'Préparation',
  en_cours:    'En cours',
  termine:     'Terminé',
}

interface WorksiteWithProgress extends Worksite {
  nbTerminees: number
  nbTotal: number
}

export default function VueEnsemblePage() {
  const navigate = useNavigate()
  const [chantiers, setChantiers] = useState<WorksiteWithProgress[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      const { data: ws } = await supabase
        .from('worksites')
        .select('*')
        .order('created_at', { ascending: false })

      if (!ws) { setLoading(false); return }

      const enrichis = await Promise.all(
        ws.map(async (w) => {
          const { data: ops } = await supabase
            .from('operations')
            .select('status')
            .eq('worksite_id', w.id)
          const nbTerminees = (ops ?? []).filter(o => o.status === 'terminee').length
          const nbTotal     = (ops ?? []).length
          return { ...w, nbTerminees, nbTotal } as WorksiteWithProgress
        })
      )

      setChantiers(enrichis)
      setLoading(false)
    }
    load()
  }, [])

  function voyant(c: WorksiteWithProgress) {
    if (c.status === 'termine') return { bg: '#dcfce7', color: '#16a34a', label: '● Terminé' }
    if (c.nbTotal === 0)        return { bg: '#f1f5f9', color: '#6b7f8f', label: '● Préparation' }
    if (c.nbTerminees === c.nbTotal) return { bg: '#dcfce7', color: '#16a34a', label: '● Terminé' }
    return { bg: '#e8f4fc', color: '#1e7aad', label: '● En cours' }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Chantiers</h1>
        <button
          className="btn btn-primary"
          style={{ minHeight: '2.5rem', padding: '0.5rem 1rem', fontSize: '0.9rem', gap: '0.35rem' }}
          onClick={() => navigate('/direction/nouveau-chantier')}
        >
          <Plus size={17} />
          Nouveau chantier
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
          <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      ) : chantiers.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: '0 0 1rem', fontWeight: 500 }}>Aucun chantier pour l'instant.</p>
          <button className="btn btn-primary btn-lg" onClick={() => navigate('/direction/nouveau-chantier')}>
            <Plus size={18} />
            Créer le premier chantier
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {chantiers.map(c => {
            const v   = voyant(c)
            const pct = c.nbTotal > 0 ? Math.round((c.nbTerminees / c.nbTotal) * 100) : 0
            return (
              <div key={c.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{c.name}</p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                      {c.client}
                    </p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                      {c.location}
                    </p>
                  </div>
                  <span style={{ background: v.bg, color: v.color, borderRadius: '999px', padding: '0.25rem 0.75rem', fontSize: '0.78rem', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {v.label}
                  </span>
                </div>

                <div style={{ marginTop: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <div style={{ flex: 1, height: '6px', background: '#e5e7eb', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: v.color, borderRadius: '999px', transition: 'width 0.3s' }} />
                  </div>
                  <span style={{ fontSize: '0.8rem', color: 'var(--color-texte-doux)', whiteSpace: 'nowrap' }}>
                    {c.nbTerminees}/{c.nbTotal} op. · {pct}%
                  </span>
                </div>

                <p style={{ margin: '0.4rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                  {STATUS_LABELS[c.status]}
                </p>
              </div>
            )
          })}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
