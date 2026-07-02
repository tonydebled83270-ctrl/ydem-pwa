import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import type { Request, Blocage, BlocageType } from '@/types'
import { BLOCAGE_LABELS } from '@/types'
import { Info, AlertTriangle, ShieldAlert, CheckCircle, Loader, Package, Wrench, Unlock } from 'lucide-react'

type Filtre = 'attente' | 'traite' | 'tous'

interface RequestEnrichi extends Request {
  user_name?: string
  worksite_name?: string
}

interface BlocageEnrichi extends Blocage {
  reporter_name?: string
}

const KIND_LABELS: Record<string, string> = {
  info:     'Information',
  materiel: 'Besoin matériel',
  panne:    'Panne / problème',
  securite: 'Urgence sécurité',
}

const KIND_ICONS: Record<string, React.ReactNode> = {
  info:     <Info size={20} />,
  materiel: <Package size={20} />,
  panne:    <Wrench size={20} />,
  securite: <ShieldAlert size={20} />,
}

const LEVEL_CFG: Record<number, { label: string; bg: string; color: string; border: string }> = {
  1: { label: 'Info / Besoin',    bg: '#e8f4fc', color: '#1e7aad', border: '#3FA0D6' },
  2: { label: 'Blocage (ancien)', bg: '#fff7ed', color: '#ea580c', border: '#fb923c' },
  3: { label: 'URGENCE SÉCURITÉ', bg: '#fee2e2', color: '#dc2626', border: '#dc2626' },
}

export default function SignalementsPage() {
  const { user }    = useAuth()
  const { worksite } = useWorksite()

  const [requests,  setRequests]  = useState<RequestEnrichi[]>([])
  const [blocages,  setBlocages]  = useState<BlocageEnrichi[]>([])
  const [loading,   setLoading]   = useState(true)
  const [filtre,    setFiltre]    = useState<Filtre>('attente')
  const [handling,  setHandling]  = useState<string | null>(null)
  const [levering,  setLevering]  = useState<string | null>(null)
  const [confirmerLever, setConfirmerLever] = useState<string | null>(null)

  async function load() {
    setLoading(true)

    if (!worksite) {
      setRequests([])
      setLoading(false)
      return
    }

    const { data: reqs } = await supabase
      .from('requests')
      .select('*')
      .eq('worksite_id', worksite.id)
      .order('at', { ascending: false })

    if (reqs && reqs.length > 0) {
      const userIds = [...new Set(reqs.map(r => r.user_id))]
      const wsIds   = [...new Set(reqs.map(r => r.worksite_id))]
      const [{ data: users }, { data: ws }] = await Promise.all([
        supabase.from('users').select('id, name').in('id', userIds),
        supabase.from('worksites').select('id, name').in('id', wsIds),
      ])
      const uMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))
      const wMap = Object.fromEntries((ws ?? []).map(w => [w.id, w.name]))
      setRequests(reqs.map(r => ({ ...r, user_name: uMap[r.user_id], worksite_name: wMap[r.worksite_id] })) as RequestEnrichi[])
    } else {
      setRequests([])
    }

    if (worksite) {
      const { data: blocs } = await supabase
        .from('blocages')
        .select('*')
        .eq('worksite_id', worksite.id)
        .is('resolved_at', null)
        .order('started_at', { ascending: false })

      const blocRaw = (blocs ?? []) as Blocage[]
      if (blocRaw.length > 0) {
        const reporterIds = [...new Set(blocRaw.filter(b => b.reported_by).map(b => b.reported_by as string))]
        const { data: reporters } = reporterIds.length > 0
          ? await supabase.from('users').select('id, name').in('id', reporterIds)
          : { data: [] }
        const rMap = Object.fromEntries((reporters ?? []).map(u => [u.id, u.name]))
        setBlocages(blocRaw.map(b => ({ ...b, reporter_name: b.reported_by ? rMap[b.reported_by] : undefined })))
      } else {
        setBlocages([])
      }
    } else {
      setBlocages([])
    }

    setLoading(false)
  }

  useEffect(() => { load() }, [worksite?.id])

  async function marquerTraite(id: string) {
    setHandling(id)
    await supabase.from('requests').update({ handled: true }).eq('id', id)
    setRequests(prev => prev.map(r => r.id === id ? { ...r, handled: true } : r))
    setHandling(null)
  }

  async function leverBlocage(id: string) {
    if (!user) return
    setLevering(id)
    await supabase.from('blocages').update({
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    }).eq('id', id)
    setBlocages(prev => prev.filter(b => b.id !== id))
    setLevering(null)
  }

  const filtrées  = requests.filter(r =>
    filtre === 'tous'    ? true :
    filtre === 'attente' ? !r.handled :
    r.handled
  )
  const nbAttente = requests.filter(r => !r.handled).length
  const nbTraites = requests.filter(r => r.handled).length

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Signalements</h1>

      {/* ── Blocages actifs ── */}
      {!loading && blocages.length > 0 && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertTriangle size={14} /> Blocages actifs ({blocages.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {blocages.map(b => (
              <div key={b.id} className="card" style={{ border: '2px solid #dc2626', background: '#fff5f5' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <span style={{ fontWeight: 800, color: '#dc2626', fontSize: '0.95rem', flex: 1, marginRight: '0.5rem' }}>
                    {BLOCAGE_LABELS[b.type as BlocageType] ?? b.type}
                  </span>
                  <span style={{ fontSize: '0.78rem', color: '#dc2626', fontWeight: 600, flexShrink: 0 }}>
                    {new Date(b.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {b.description && (
                  <p style={{ margin: '0 0 0.6rem', fontSize: '0.88rem', color: '#7f1d1d', lineHeight: 1.45, background: '#fee2e2', borderRadius: '0.45rem', padding: '0.5rem 0.7rem' }}>
                    {b.description}
                  </p>
                )}

                <p style={{ margin: '0 0 0.75rem', fontSize: '0.78rem', color: '#dc2626' }}>
                  Signalé par <strong>{b.reporter_name ?? '—'}</strong>
                  {' · '}
                  {new Date(b.started_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                </p>

                {confirmerLever === b.id ? (
                  <div style={{ background: '#fee2e2', borderRadius: '0.65rem', padding: '0.85rem' }}>
                    <p style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', fontWeight: 700, color: '#7f1d1d' }}>
                      Confirmer la levée du blocage ?
                    </p>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={() => setConfirmerLever(null)}
                        style={{ flex: 1, padding: '0.65rem', borderRadius: '0.55rem', background: 'var(--color-fond)', border: '1px solid var(--color-bordure)', fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer' }}>
                        Annuler
                      </button>
                      <button onClick={() => { setConfirmerLever(null); leverBlocage(b.id) }} disabled={levering === b.id}
                        style={{ flex: 2, padding: '0.65rem', borderRadius: '0.55rem', background: '#16a34a', color: '#fff', border: 'none', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                        {levering === b.id
                          ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                          : <><Unlock size={16} /> Oui, lever le blocage</>}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button onClick={() => setConfirmerLever(b.id)}
                    style={{
                      width: '100%', padding: '0.75rem', borderRadius: '0.65rem',
                      background: '#16a34a', color: '#fff', border: 'none',
                      fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                    }}>
                    <Unlock size={18} /> Lever le blocage
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Compteurs signalements ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1rem' }}>
        <div className="card" style={{ textAlign: 'center', padding: '0.85rem', background: nbAttente > 0 ? '#fee2e2' : undefined }}>
          <p style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: nbAttente > 0 ? '#dc2626' : '#6b7f8f' }}>
            {nbAttente}
          </p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>En attente</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.85rem' }}>
          <p style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: '#16a34a' }}>{nbTraites}</p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>Traités</p>
        </div>
      </div>

      {/* ── Filtres ── */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {([['attente', 'En attente'], ['traite', 'Traités'], ['tous', 'Tous']] as [Filtre, string][]).map(([f, label]) => (
          <button key={f} onClick={() => setFiltre(f)}
            style={{
              flex: 1, padding: '0.55rem', borderRadius: '0.65rem', border: '1.5px solid',
              borderColor: filtre === f ? 'var(--color-ydem)' : 'var(--color-bordure)',
              background:  filtre === f ? 'var(--color-ydem-light)' : 'var(--color-fond)',
              color:       filtre === f ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              fontSize: '0.85rem', fontWeight: filtre === f ? 700 : 400, cursor: 'pointer',
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Liste signalements ── */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : filtrées.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <CheckCircle size={40} color="#16a34a" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
          <p style={{ margin: 0, fontWeight: 600 }}>
            {filtre === 'attente' ? 'Aucun signalement en attente' : 'Aucun signalement'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {filtrées.map(r => {
            const lc = LEVEL_CFG[r.level] ?? LEVEL_CFG[1]
            return (
              <div key={r.id} className="card"
                style={{ border: `2px solid ${r.handled ? 'var(--color-bordure)' : lc.border}`, opacity: r.handled ? 0.75 : 1 }}>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: lc.bg, color: lc.color, borderRadius: '999px', padding: '0.25rem 0.85rem', fontSize: '0.82rem', fontWeight: 800 }}>
                    {r.level === 3 ? <ShieldAlert size={15} /> : r.level === 2 ? <AlertTriangle size={15} /> : <Info size={15} />}
                    {lc.label}
                  </span>
                  {r.handled && (
                    <span style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <CheckCircle size={14} /> Traité
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                  <span style={{ color: lc.color }}>{KIND_ICONS[r.kind]}</span>
                  <span style={{ fontWeight: 700, fontSize: '1rem' }}>{KIND_LABELS[r.kind] ?? r.kind}</span>
                </div>

                {r.article && (
                  <div style={{ background: 'var(--color-fond)', borderRadius: '0.5rem', padding: '0.5rem 0.75rem', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.85rem' }}>
                      Article : <strong>{r.article}</strong>
                      {r.qty != null && <span style={{ color: 'var(--color-texte-doux)' }}> × {r.qty}</span>}
                    </span>
                  </div>
                )}

                {r.description && (
                  <div style={{ background: 'var(--color-fond)', borderRadius: '0.5rem', padding: '0.6rem 0.75rem', marginBottom: '0.5rem' }}>
                    <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.45 }}>{r.description}</p>
                  </div>
                )}

                {(r as { photo_url?: string }).photo_url && (
                  <a href={(r as { photo_url?: string }).photo_url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginBottom: '0.5rem' }}>
                    <img src={(r as { photo_url?: string }).photo_url} alt="Photo signalement"
                      style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', borderRadius: '0.55rem', display: 'block', border: '1px solid var(--color-bordure)' }} />
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>Appuie pour agrandir</p>
                  </a>
                )}

                <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                  Par <strong>{r.user_name ?? '—'}</strong>
                  {r.worksite_name ? ` · ${r.worksite_name}` : ''}
                  {' · '}
                  {new Date(r.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  {' '}
                  {new Date(r.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </p>

                {!r.handled && (
                  <button onClick={() => marquerTraite(r.id)} disabled={handling === r.id}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '0.65rem', background: '#16a34a', color: '#fff', border: 'none', fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    {handling === r.id
                      ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                      : <><CheckCircle size={18} /> Marquer comme traité</>}
                  </button>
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
