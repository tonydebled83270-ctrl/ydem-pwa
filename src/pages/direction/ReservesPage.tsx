import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Reserve } from '@/types'
import { AlertCircle, CheckCircle, Loader, Filter } from 'lucide-react'

type Filtre = 'toutes' | 'ouverte' | 'traitee'

const SEV_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
  faible:   { label: 'Faible',   bg: '#dcfce7', color: '#15803d' },
  moyenne:  { label: 'Moyenne',  bg: '#fef9c3', color: '#92400e' },
  critique: { label: 'Critique', bg: '#fee2e2', color: '#dc2626' },
}

interface ReserveEnrichie extends Reserve {
  worksite_name?:   string
  worksite_status?: string
  creator_name?:    string
}

export default function ReservesPage() {
  const { user } = useAuth()
  const [reserves, setReserves] = useState<ReserveEnrichie[]>([])
  const [loading,  setLoading]  = useState(true)
  const [filtre,   setFiltre]   = useState<Filtre>('ouverte')
  const [treating, setTreating] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const { data: res } = await supabase
      .from('reserves')
      .select('*')
      .order('created_at', { ascending: false })

    if (!res) { setLoading(false); return }

    const wsIds   = [...new Set(res.map(r => r.worksite_id))]
    const userIds = [...new Set(res.map(r => r.created_by).filter(Boolean))] as string[]

    const [{ data: ws }, { data: users }] = await Promise.all([
      supabase.from('worksites').select('id, name, status').in('id', wsIds),
      supabase.from('users').select('id, name').in('id', userIds),
    ])

    const wsMap   = Object.fromEntries((ws   ?? []).map(w => [w.id, { name: w.name, status: w.status }]))
    const userMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))

    setReserves(res.map(r => ({
      ...r,
      worksite_name:   wsMap[r.worksite_id]?.name,
      worksite_status: wsMap[r.worksite_id]?.status,
      creator_name:    r.created_by ? userMap[r.created_by] : undefined,
    })) as ReserveEnrichie[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function marquerTraitee(id: string) {
    if (!user) return
    setTreating(id)
    const now = new Date().toISOString()
    await supabase
      .from('reserves')
      .update({ status: 'traitee', resolved_at: now, resolved_by: user.id })
      .eq('id', id)
    const reserve = reserves.find(r => r.id === id)
    void supabase.from('journal').insert({
      type: 'reserve_treated', author: user.id, role: user.role, at: now,
      action: `Réserve traitée — ${reserve?.title ?? ''}`,
      detail: { chantier: reserve?.worksite_name, reserve: reserve?.title, severite: reserve?.severity },
    })
    await load()
    setTreating(null)
  }

  const filtrees = reserves.filter(r => {
    if (filtre === 'ouverte') {
      if (r.worksite_status === 'termine') return false
      return r.status === 'ouverte'
    }
    return filtre === 'toutes' || r.status === filtre
  })
  const nbOuvertes = reserves.filter(r => r.status === 'ouverte').length
  const nbTraitees = reserves.filter(r => r.status === 'traitee').length

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Réserves qualité</h1>

      {/* Compteurs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1rem' }}>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem' }}>
          <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#dc2626' }}>{nbOuvertes}</p>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>Ouvertes</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem' }}>
          <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#16a34a' }}>{nbTraitees}</p>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>Traitées</p>
        </div>
      </div>

      {/* Filtre */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', alignItems: 'center' }}>
        <Filter size={16} color="var(--color-texte-doux)" />
        {(['ouverte', 'traitee', 'toutes'] as Filtre[]).map(f => (
          <button
            key={f}
            onClick={() => setFiltre(f)}
            style={{
              padding: '0.35rem 0.85rem', borderRadius: '999px', border: '1.5px solid',
              borderColor: filtre === f ? 'var(--color-ydem)' : 'var(--color-bordure)',
              background:  filtre === f ? 'var(--color-ydem-light)' : 'var(--color-fond)',
              color:       filtre === f ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              fontSize: '0.82rem', fontWeight: filtre === f ? 700 : 400,
              cursor: 'pointer', textTransform: 'capitalize',
            }}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Liste */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '2rem', color: 'var(--color-texte-doux)' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite' }} />
        </div>
      ) : filtrees.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <AlertCircle size={36} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
          <p style={{ margin: 0, fontWeight: 500 }}>
            {filtre === 'ouverte' ? 'Aucune réserve ouverte' : filtre === 'traitee' ? 'Aucune réserve traitée' : 'Aucune réserve'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {filtrees.map(r => {
            const sev        = r.severity ? SEV_CONFIG[r.severity] : null
            const isTreating = treating === r.id

            return (
              <div key={r.id} className="card" style={{ opacity: r.status === 'traitee' ? 0.75 : 1 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', marginBottom: '0.4rem' }}>
                  <div style={{ flexShrink: 0, marginTop: '0.1rem', color: r.status === 'traitee' ? '#16a34a' : '#dc2626' }}>
                    {r.status === 'traitee' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{r.title}</p>
                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      {r.worksite_name ?? '—'}
                      {r.creator_name ? ` · ${r.creator_name}` : ''}
                      {r.worksite_status === 'termine' && (
                        <span style={{ background: '#f1f5f9', color: '#64748b', borderRadius: '999px', padding: '0.05rem 0.5rem', fontSize: '0.7rem', fontWeight: 600 }}>
                          Chantier terminé
                        </span>
                      )}
                    </p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                      {new Date(r.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                  {sev && (
                    <span style={{ background: sev.bg, color: sev.color, borderRadius: '999px', padding: '0.15rem 0.65rem', fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                      {sev.label}
                    </span>
                  )}
                </div>

                {r.photo_url && (
                  <img
                    src={r.photo_url} alt="Photo réserve"
                    style={{ width: '100%', maxHeight: '140px', objectFit: 'cover', borderRadius: '0.5rem', marginBottom: '0.5rem' }}
                  />
                )}

                {r.status === 'ouverte' && (
                  <button
                    className="btn btn-lg btn-full"
                    style={{ background: '#16a34a', color: '#fff', marginTop: '0.25rem' }}
                    onClick={() => marquerTraitee(r.id)}
                    disabled={isTreating}
                  >
                    {isTreating
                      ? <Loader size={17} style={{ animation: 'spin 1s linear infinite' }} />
                      : <><CheckCircle size={17} /> Marquer comme traitée</>}
                  </button>
                )}

                {r.status === 'traitee' && r.resolved_at && (
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#16a34a', fontWeight: 600 }}>
                    Traitée le {new Date(r.resolved_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  </p>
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
