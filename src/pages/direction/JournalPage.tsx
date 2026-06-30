import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { JournalEntry } from '@/types'
import { BookOpen, Loader } from 'lucide-react'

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

function getTypeStyle(type: string) {
  return TYPE_COLORS[type] ?? { bg: '#f1f5f9', color: '#6b7f8f' }
}

function getTypeLabel(type: string) {
  return TYPE_LABELS[type] ?? type.replace(/_/g, ' ')
}

export default function JournalPage() {
  const [entries,  setEntries]  = useState<EntryEnrichie[]>([])
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    async function load() {
      const { data: journal } = await supabase
        .from('journal')
        .select('*')
        .order('at', { ascending: false })
        .limit(100)

      if (!journal || journal.length === 0) {
        setEntries([]); setLoading(false); return
      }

      const authorIds = [...new Set(journal.map(e => e.author).filter(Boolean))] as string[]
      const { data: users } = authorIds.length > 0
        ? await supabase.from('users').select('id, name').in('id', authorIds)
        : { data: [] }

      const uMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))

      setEntries(journal.map(e => ({
        ...e,
        author_name: e.author ? uMap[e.author] : undefined,
      })) as EntryEnrichie[])
      setLoading(false)
    }
    load()
  }, [])

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Journal</h1>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : entries.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <BookOpen size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)', display: 'block' }} />
          <p style={{ margin: 0, fontWeight: 500 }}>Journal vide</p>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
            Les actions importantes (validations, corrections) apparaîtront ici.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {entries.map(e => {
            const style = getTypeStyle(e.type)
            const date  = new Date(e.at)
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
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
