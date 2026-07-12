import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { JournalEntry } from '@/types'
import { BookOpen, Loader, ChevronDown } from 'lucide-react'

interface EntryEnrichie extends JournalEntry {
  author_name?: string
}

const TYPE_COLORS: Record<string, { bg: string; color: string }> = {
  operation_start:    { bg: '#e8f4fc', color: '#1e7aad' },
  operation_validate: { bg: '#dcfce7', color: '#16a34a' },
  correction:         { bg: '#fff7ed', color: '#ea580c' },
  reserve_treated:    { bg: '#f0fdf4', color: '#15803d' },
  urgence:            { bg: '#fee2e2', color: '#dc2626' },
  cloture_chantier:   { bg: '#f3e8ff', color: '#7e22ce' },
}

const TYPE_LABELS: Record<string, string> = {
  operation_start:    'Démarrage opération',
  operation_validate: 'Validation opération',
  correction:         'Correction',
  reserve_treated:    'Réserve traitée',
  urgence:            'Blocage / urgence',
  cloture_chantier:   'Clôture chantier',
}

const PERIODES = [
  { label: '7 jours',  days: 7  },
  { label: '30 jours', days: 30 },
  { label: '90 jours', days: 90 },
]

const PAGE_SIZE = 25

function getTypeStyle(type: string) {
  return TYPE_COLORS[type] ?? { bg: '#f1f5f9', color: '#6b7f8f' }
}

function getTypeLabel(type: string) {
  return TYPE_LABELS[type] ?? type.replace(/_/g, ' ')
}

export default function JournalPage() {
  const [entries,  setEntries]  = useState<EntryEnrichie[]>([])
  const [total,    setTotal]    = useState(0)
  const [loading,  setLoading]  = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [page,     setPage]     = useState(0)

  /* Filtres */
  const [periodeIdx,   setPeriodeIdx]   = useState(1)          // 30 jours par défaut
  const [filtreWsId,   setFiltreWsId]   = useState('')
  const [filtreType,   setFiltreType]   = useState('')

  /* Liste chantiers pour le filtre */
  const [chantiers, setChantiers] = useState<{ id: string; name: string }[]>([])

  /* Charger la liste des chantiers une seule fois */
  useEffect(() => {
    supabase.from('worksites').select('id, name').order('created_at', { ascending: false })
      .then(({ data }) => setChantiers(data ?? []))
  }, [])

  /* Charger les entrées (reset à page 0 quand filtre change) */
  useEffect(() => {
    setPage(0)
    setEntries([])
    loadEntries(0, true)
  }, [periodeIdx, filtreWsId, filtreType])

  async function loadEntries(p: number, reset: boolean) {
    if (reset) setLoading(true); else setLoadingMore(true)

    const since = new Date(Date.now() - PERIODES[periodeIdx].days * 86_400_000).toISOString()

    let q = supabase
      .from('journal')
      .select('*', { count: 'exact' })
      .gte('at', since)
      .order('at', { ascending: false })
      .range(p * PAGE_SIZE, p * PAGE_SIZE + PAGE_SIZE - 1)

    if (filtreType) q = q.eq('type', filtreType)
    if (filtreWsId) q = q.filter('detail->>worksite_id', 'eq', filtreWsId)

    const { data: journal, count } = await q
    setTotal(count ?? 0)

    if (!journal || journal.length === 0) {
      if (reset) setEntries([])
      setLoading(false); setLoadingMore(false)
      return
    }

    const authorIds = [...new Set(journal.map(e => e.author).filter(Boolean))] as string[]
    const { data: users } = authorIds.length > 0
      ? await supabase.from('users').select('id, name').in('id', authorIds)
      : { data: [] }

    const uMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))
    const enriched = journal.map(e => ({
      ...e,
      author_name: e.author ? uMap[e.author] : undefined,
    })) as EntryEnrichie[]

    setEntries(prev => reset ? enriched : [...prev, ...enriched])
    setLoading(false)
    setLoadingMore(false)
  }

  function chargerPlus() {
    const next = page + 1
    setPage(next)
    loadEntries(next, false)
  }

  const hasMore = entries.length < total

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Journal</h1>

      {/* Filtres */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>

        {/* Période */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <select
            value={periodeIdx}
            onChange={e => setPeriodeIdx(Number(e.target.value))}
            style={{
              appearance: 'none', padding: '0.45rem 2rem 0.45rem 0.75rem',
              background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
              borderRadius: '0.55rem', fontSize: '0.83rem', fontWeight: 600,
              color: 'var(--color-texte)', cursor: 'pointer',
            }}
          >
            {PERIODES.map((p, i) => <option key={i} value={i}>{p.label}</option>)}
          </select>
          <ChevronDown size={14} style={{ position: 'absolute', right: '0.5rem', pointerEvents: 'none', color: 'var(--color-texte-doux)' }} />
        </div>

        {/* Chantier */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <select
            value={filtreWsId}
            onChange={e => setFiltreWsId(e.target.value)}
            style={{
              appearance: 'none', padding: '0.45rem 2rem 0.45rem 0.75rem',
              background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
              borderRadius: '0.55rem', fontSize: '0.83rem', fontWeight: 600,
              color: filtreWsId ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              cursor: 'pointer', maxWidth: '180px',
            }}
          >
            <option value="">Tous les chantiers</option>
            {chantiers.map(ws => (
              <option key={ws.id} value={ws.id}>{ws.name}</option>
            ))}
          </select>
          <ChevronDown size={14} style={{ position: 'absolute', right: '0.5rem', pointerEvents: 'none', color: 'var(--color-texte-doux)' }} />
        </div>

        {/* Type */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
          <select
            value={filtreType}
            onChange={e => setFiltreType(e.target.value)}
            style={{
              appearance: 'none', padding: '0.45rem 2rem 0.45rem 0.75rem',
              background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
              borderRadius: '0.55rem', fontSize: '0.83rem', fontWeight: 600,
              color: filtreType ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              cursor: 'pointer',
            }}
          >
            <option value="">Tous les types</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <ChevronDown size={14} style={{ position: 'absolute', right: '0.5rem', pointerEvents: 'none', color: 'var(--color-texte-doux)' }} />
        </div>

        {/* Compteur */}
        {!loading && (
          <span style={{ marginLeft: 'auto', fontSize: '0.8rem', color: 'var(--color-texte-doux)', alignSelf: 'center' }}>
            {total} entrée{total > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : entries.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <BookOpen size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)', display: 'block' }} />
          <p style={{ margin: 0, fontWeight: 500 }}>Aucune entrée</p>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
            {filtreWsId || filtreType ? 'Essaie de changer les filtres.' : 'Les actions importantes (validations, corrections) apparaîtront ici.'}
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {entries.map(e => {
              const style = getTypeStyle(e.type)
              const date  = new Date(e.at)
              const wsName = (e.detail as Record<string, unknown>)?.chantier as string | undefined
              return (
                <div key={e.id} style={{ background: 'var(--color-surface)', borderRadius: '0.75rem', padding: '0.75rem 0.9rem', border: '1px solid var(--color-bordure)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.25rem' }}>
                    <span style={{ background: style.bg, color: style.color, borderRadius: '999px', padding: '0.12rem 0.6rem', fontSize: '0.7rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {getTypeLabel(e.type)}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--color-texte-doux)', whiteSpace: 'nowrap' }}>
                      {date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} {date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600 }}>{e.action}</p>
                  {wsName && !filtreWsId && (
                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.75rem', color: 'var(--color-ydem-dark)', fontWeight: 600 }}>
                      {wsName}
                    </p>
                  )}
                  {e.reason && (
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                      Motif : {e.reason}
                    </p>
                  )}
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
                    {e.author_name ?? '—'} · {e.role}
                  </p>
                </div>
              )
            })}
          </div>

          {hasMore && (
            <button
              onClick={chargerPlus}
              disabled={loadingMore}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem',
                width: '100%', marginTop: '0.75rem', padding: '0.75rem',
                background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)',
                borderRadius: '0.75rem', cursor: loadingMore ? 'default' : 'pointer',
                fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-texte-doux)',
              }}
            >
              {loadingMore
                ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                : `Charger plus (${total - entries.length} restantes)`}
            </button>
          )}
        </>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
