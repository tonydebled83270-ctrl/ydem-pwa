import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import type { Blocage, BlocageType } from '@/types'
import { BLOCAGE_LABELS } from '@/types'
import { Clock, CheckCircle, Loader, ChevronDown, ChevronUp } from 'lucide-react'

interface BlocageFull extends Blocage {
  worksite_name?: string
  reporter_name?: string
  resolver_name?: string
}

function formatDuree(startedAt: string, endedAt?: string | null): string {
  const end = endedAt ? new Date(endedAt).getTime() : Date.now()
  const ms  = end - new Date(startedAt).getTime()
  const h   = Math.floor(ms / 3600000)
  const m   = Math.floor((ms % 3600000) / 60000)
  if (h === 0) return `${m} min`
  return `${h}h${m.toString().padStart(2, '0')}`
}

export default function BlocagesPage() {
  const [blocages,  setBlocages]  = useState<BlocageFull[]>([])
  const [loading,   setLoading]   = useState(true)
  const [onglet,    setOnglet]    = useState<'actifs' | 'historique'>('actifs')
  const [expanded,  setExpanded]  = useState<Set<string>>(new Set())

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    const { data: blocs } = await supabase
      .from('blocages')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(200)

    if (!blocs || blocs.length === 0) { setBlocages([]); setLoading(false); return }

    const wsIds = [...new Set((blocs as Blocage[]).map(b => b.worksite_id))]
    const userIds = [...new Set([
      ...(blocs as Blocage[]).filter(b => b.reported_by).map(b => b.reported_by as string),
      ...(blocs as Blocage[]).filter(b => b.resolved_by).map(b => b.resolved_by as string),
    ])]

    const [{ data: ws }, { data: users }] = await Promise.all([
      supabase.from('worksites').select('id, name').in('id', wsIds),
      userIds.length > 0 ? supabase.from('users').select('id, name').in('id', userIds) : { data: [] },
    ])

    const wMap = Object.fromEntries((ws ?? []).map((w: { id: string; name: string }) => [w.id, w.name]))
    const uMap = Object.fromEntries((users ?? []).map((u: { id: string; name: string }) => [u.id, u.name]))

    setBlocages((blocs as Blocage[]).map(b => ({
      ...b,
      worksite_name:  wMap[b.worksite_id] ?? '—',
      reporter_name:  b.reported_by ? uMap[b.reported_by] : undefined,
      resolver_name:  b.resolved_by ? uMap[b.resolved_by] : undefined,
    })))
    setLoading(false)
  }

  function toggleExpand(id: string) {
    setExpanded(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const actifs     = blocages.filter(b => !b.resolved_at)
  const historique = blocages.filter(b => !!b.resolved_at)
  const liste      = onglet === 'actifs' ? actifs : historique

  // Durée totale bloquée (historique)
  const dureesTotalesH = historique.reduce((acc, b) => {
    if (!b.resolved_at) return acc
    return acc + (new Date(b.resolved_at).getTime() - new Date(b.started_at).getTime()) / 3600000
  }, 0)

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '0.35rem' }}>Dossiers de blocage</h1>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
        Tous les arrêts de chantier — valeur de preuve légale
      </p>

      {/* Stats globales */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.55rem', marginBottom: '1.25rem' }}>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem', background: actifs.length > 0 ? '#fee2e2' : undefined }}>
          <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: actifs.length > 0 ? '#dc2626' : '#6b7f8f' }}>
            {actifs.length}
          </p>
          <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>En cours</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem' }}>
          <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 800, color: '#1a2332' }}>{historique.length}</p>
          <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>Total levés</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.75rem' }}>
          <p style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#1a2332' }}>
            {dureesTotalesH >= 1 ? `${Math.round(dureesTotalesH)}h` : `${Math.round(dureesTotalesH * 60)}m`}
          </p>
          <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>Temps bloqué</p>
        </div>
      </div>

      {/* Onglets */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {(['actifs', 'historique'] as const).map(o => (
          <button key={o} onClick={() => setOnglet(o)}
            style={{
              flex: 1, padding: '0.6rem', borderRadius: '0.65rem', border: '1.5px solid',
              borderColor: onglet === o ? 'var(--color-ydem)' : 'var(--color-bordure)',
              background:  onglet === o ? 'var(--color-ydem-light)' : 'var(--color-fond)',
              color:       onglet === o ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              fontSize: '0.88rem', fontWeight: onglet === o ? 700 : 400, cursor: 'pointer',
            }}>
            {o === 'actifs' ? `En cours (${actifs.length})` : `Historique (${historique.length})`}
          </button>
        ))}
      </div>

      {/* Contenu */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : liste.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <CheckCircle size={40} color="#16a34a" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
          <p style={{ margin: 0, fontWeight: 600 }}>
            {onglet === 'actifs' ? 'Aucun chantier bloqué en ce moment' : 'Aucun blocage dans l\'historique'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {liste.map(b => {
            const isActif   = !b.resolved_at
            const isOpen    = expanded.has(b.id)
            return (
              <div key={b.id} className="card"
                style={{ border: `2px solid ${isActif ? '#dc2626' : '#86efac'}`, background: isActif ? '#fff5f5' : '#f0fdf4' }}>

                {/* En-tête cliquable */}
                <button
                  onClick={() => toggleExpand(b.id)}
                  style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, marginRight: '0.5rem' }}>
                      {/* Chantier */}
                      <p style={{ margin: '0 0 0.2rem', fontSize: '0.75rem', fontWeight: 700, color: isActif ? '#dc2626' : '#15803d', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {b.worksite_name}
                      </p>
                      {/* Type */}
                      <p style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: isActif ? '#7f1d1d' : '#14532d' }}>
                        {BLOCAGE_LABELS[b.type as BlocageType] ?? b.type}
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.3rem', flexShrink: 0 }}>
                      {/* Badge durée */}
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: isActif ? '#dc2626' : '#16a34a', color: '#fff', borderRadius: '999px', padding: '0.2rem 0.6rem', fontSize: '0.75rem', fontWeight: 700 }}>
                        <Clock size={11} />
                        {formatDuree(b.started_at, b.resolved_at)}
                      </span>
                      {isOpen ? <ChevronUp size={15} color="var(--color-texte-doux)" /> : <ChevronDown size={15} color="var(--color-texte-doux)" />}
                    </div>
                  </div>

                  {/* Méta compact */}
                  <p style={{ margin: '0.4rem 0 0', fontSize: '0.75rem', color: isActif ? '#dc2626' : '#6b7f8f' }}>
                    {new Date(b.started_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {' à '}
                    {new Date(b.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    {b.resolved_at && (
                      <> &rarr; {new Date(b.resolved_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} {new Date(b.resolved_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</>
                    )}
                  </p>
                </button>

                {/* Détail déployable */}
                {isOpen && (
                  <div style={{ marginTop: '0.85rem', borderTop: `1px solid ${isActif ? '#fca5a5' : '#86efac'}`, paddingTop: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>

                    {/* Description */}
                    {b.description && (
                      <div>
                        <p style={{ margin: '0 0 0.2rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase' }}>Motif</p>
                        <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.45 }}>{b.description}</p>
                      </div>
                    )}

                    {/* Photo du blocage */}
                    {b.photo_url && (
                      <div>
                        <p style={{ margin: '0 0 0.2rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase' }}>Photo au moment du blocage</p>
                        <a href={b.photo_url} target="_blank" rel="noopener noreferrer">
                          <img src={b.photo_url} alt="Photo blocage"
                            style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', borderRadius: '0.55rem', border: `1px solid ${isActif ? '#fca5a5' : '#86efac'}`, display: 'block' }} />
                        </a>
                      </div>
                    )}

                    {/* Signalé par */}
                    <div style={{ display: 'flex', gap: '1.5rem' }}>
                      <div>
                        <p style={{ margin: '0 0 0.15rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase' }}>Signalé par</p>
                        <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>{b.reporter_name ?? '—'}</p>
                      </div>
                      {b.resolver_name && (
                        <div>
                          <p style={{ margin: '0 0 0.15rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase' }}>Levé par</p>
                          <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>{b.resolver_name}</p>
                        </div>
                      )}
                    </div>

                    {/* Note de résolution */}
                    {b.resolution_note && (
                      <div style={{ background: '#dcfce7', borderRadius: '0.5rem', padding: '0.6rem 0.75rem' }}>
                        <p style={{ margin: '0 0 0.2rem', fontSize: '0.72rem', fontWeight: 700, color: '#15803d', textTransform: 'uppercase' }}>Note de résolution</p>
                        <p style={{ margin: 0, fontSize: '0.88rem', fontStyle: 'italic', color: '#14532d' }}>"{b.resolution_note}"</p>
                      </div>
                    )}

                    {/* Photo de résolution */}
                    {b.resolution_photo_url && (
                      <div>
                        <p style={{ margin: '0 0 0.2rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase' }}>Photo de résolution</p>
                        <a href={b.resolution_photo_url} target="_blank" rel="noopener noreferrer">
                          <img src={b.resolution_photo_url} alt="Photo résolution"
                            style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', borderRadius: '0.55rem', border: '2px solid #86efac', display: 'block' }} />
                        </a>
                      </div>
                    )}

                    {/* Identifiant technique (pour archivage) */}
                    <p style={{ margin: 0, fontSize: '0.68rem', color: '#aab4be', fontFamily: 'monospace' }}>
                      ID : {b.id}
                    </p>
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
