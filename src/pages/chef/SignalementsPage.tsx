import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import type { Request } from '@/types'
import { Info, AlertTriangle, ShieldAlert, CheckCircle, Loader, Package, Wrench } from 'lucide-react'

type Filtre = 'attente' | 'traite' | 'tous'

interface RequestEnrichi extends Request {
  user_name?: string
  worksite_name?: string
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
  1: { label: 'Niveau 1 — Info',    bg: '#e8f4fc', color: '#1e7aad', border: '#3FA0D6' },
  2: { label: 'Niveau 2 — Blocage', bg: '#fff7ed', color: '#ea580c', border: '#fb923c' },
  3: { label: 'URGENCE SÉCURITÉ',   bg: '#fee2e2', color: '#dc2626', border: '#dc2626' },
}

export default function SignalementsPage() {
  const [requests, setRequests]  = useState<RequestEnrichi[]>([])
  const [loading,  setLoading]   = useState(true)
  const [filtre,   setFiltre]    = useState<Filtre>('attente')
  const [handling, setHandling]  = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const { data: reqs } = await supabase
      .from('requests')
      .select('*')
      .order('at', { ascending: false })

    if (!reqs || reqs.length === 0) {
      setRequests([]); setLoading(false); return
    }

    const userIds = [...new Set(reqs.map(r => r.user_id))]
    const wsIds   = [...new Set(reqs.map(r => r.worksite_id))]

    const [{ data: users }, { data: ws }] = await Promise.all([
      supabase.from('users').select('id, name').in('id', userIds),
      supabase.from('worksites').select('id, name').in('id', wsIds),
    ])

    const uMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))
    const wMap = Object.fromEntries((ws ?? []).map(w => [w.id, w.name]))

    setRequests(reqs.map(r => ({
      ...r,
      user_name:     uMap[r.user_id],
      worksite_name: wMap[r.worksite_id],
    })) as RequestEnrichi[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function marquerTraite(id: string) {
    setHandling(id)
    await supabase.from('requests').update({ handled: true }).eq('id', id)
    setRequests(prev => prev.map(r => r.id === id ? { ...r, handled: true } : r))
    setHandling(null)
  }

  const filtrées     = requests.filter(r =>
    filtre === 'tous'   ? true :
    filtre === 'attente' ? !r.handled :
    r.handled
  )
  const nbAttente = requests.filter(r => !r.handled).length
  const nbTraites = requests.filter(r => r.handled).length

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Signalements</h1>

      {/* Compteurs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1rem' }}>
        <div className="card" style={{ textAlign: 'center', padding: '0.85rem', background: nbAttente > 0 ? '#fee2e2' : undefined }}>
          <p style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: nbAttente > 0 ? '#dc2626' : '#6b7f8f' }}>
            {nbAttente}
          </p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>
            En attente
          </p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.85rem' }}>
          <p style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: '#16a34a' }}>{nbTraites}</p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>Traités</p>
        </div>
      </div>

      {/* Filtres */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {([['attente', 'En attente'], ['traite', 'Traités'], ['tous', 'Tous']] as [Filtre, string][]).map(([f, label]) => (
          <button
            key={f}
            onClick={() => setFiltre(f)}
            style={{
              flex: 1, padding: '0.55rem', borderRadius: '0.65rem', border: '1.5px solid',
              borderColor: filtre === f ? 'var(--color-ydem)' : 'var(--color-bordure)',
              background:  filtre === f ? 'var(--color-ydem-light)' : 'var(--color-fond)',
              color:       filtre === f ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              fontSize: '0.85rem', fontWeight: filtre === f ? 700 : 400, cursor: 'pointer',
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Liste */}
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
              <div
                key={r.id}
                className="card"
                style={{
                  border: `2px solid ${r.handled ? 'var(--color-bordure)' : lc.border}`,
                  opacity: r.handled ? 0.75 : 1,
                }}
              >
                {/* Badge niveau */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.35rem',
                    background: lc.bg, color: lc.color,
                    borderRadius: '999px', padding: '0.25rem 0.85rem',
                    fontSize: '0.82rem', fontWeight: 800,
                  }}>
                    {r.level === 3 ? <ShieldAlert size={15} /> : r.level === 2 ? <AlertTriangle size={15} /> : <Info size={15} />}
                    {lc.label}
                  </span>
                  {r.handled && (
                    <span style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <CheckCircle size={14} /> Traité
                    </span>
                  )}
                </div>

                {/* Type + icône */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                  <span style={{ color: lc.color }}>
                    {KIND_ICONS[r.kind]}
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '1rem' }}>
                    {KIND_LABELS[r.kind] ?? r.kind}
                  </span>
                </div>

                {/* Contenu */}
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

                {/* Méta */}
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                  Par <strong>{r.user_name ?? '—'}</strong>
                  {r.worksite_name ? ` · ${r.worksite_name}` : ''}
                  {' · '}
                  {new Date(r.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  {' '}
                  {new Date(r.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </p>

                {/* Bouton Traité */}
                {!r.handled && (
                  <button
                    onClick={() => marquerTraite(r.id)}
                    disabled={handling === r.id}
                    style={{
                      width: '100%', padding: '0.75rem', borderRadius: '0.65rem',
                      background: '#16a34a', color: '#fff', border: 'none',
                      fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                    }}
                  >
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
