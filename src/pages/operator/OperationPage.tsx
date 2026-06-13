import { useEffect, useState } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type OperationType } from '@/types'
import type { TimeEntry } from '@/types'
import { Loader, Clock, CheckCircle, Tablet, ClipboardList } from 'lucide-react'
import ChecklistFinWidget from '@/components/ChecklistFinWidget'

function todayStr(): string {
  return new Date().toISOString().split('T')[0]
}

function formatTime(t: string | null): string {
  if (!t) return '—'
  return t.substring(0, 5)
}

function calcHeures(entry: TimeEntry): number | null {
  if (!entry.clock_in || !entry.clock_out) return null
  const [inH, inM]   = entry.clock_in.split(':').map(Number)
  const [outH, outM] = entry.clock_out.split(':').map(Number)
  const totalMin = (outH * 60 + outM) - (inH * 60 + inM) - (entry.pause_min ?? 0)
  return Math.max(0, totalMin / 60)
}

function formatHeures(h: number): string {
  const hh = Math.floor(h)
  const mm = Math.round((h - hh) * 60)
  return `${hh}h${mm.toString().padStart(2, '0')}`
}

export default function OperationPage() {
  const { worksite, operations, loading: wsLoading } = useWorksite()
  const { user } = useAuth()

  const [entry,   setEntry]   = useState<TimeEntry | null | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [showChecklist, setShowChecklist] = useState(false)

  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null

  useEffect(() => {
    if (!worksite || !user) return
    setLoading(true)
    const today = todayStr()

    supabase
      .from('timeentries')
      .select('*')
      .eq('worksite_id', worksite.id)
      .eq('user_id', user.id)
      .eq('date', today)
      .maybeSingle()
      .then(({ data }) => {
        setEntry(data as TimeEntry | null)
        setLoading(false)
      })
  }, [worksite, user])

  const heures = entry ? calcHeures(entry) : null
  const enCours = !!entry?.clock_in && !entry?.clock_out
  const aFini   = !!entry?.clock_in && !!entry?.clock_out

  if (wsLoading || loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
    </div>
  )

  return (
    <div>
      {/* Opération en cours */}
      {opEnCours ? (
        <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: '2px solid var(--color-ydem)' }}>
          <p style={{ margin: '0 0 0.2rem', fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-ydem-dark)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Opération en cours
          </p>
          <p style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
            {OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type}
          </p>
          {opEnCours.planned_hours != null && (
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
              Objectif : {opEnCours.planned_hours}h
            </p>
          )}
        </div>
      ) : (
        <div className="card" style={{ marginBottom: '1rem', textAlign: 'center', padding: '1.5rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0 }}>Aucune opération en cours pour l'instant.</p>
        </div>
      )}

      {/* Pointage du jour */}
      <h2 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Mon pointage aujourd'hui
      </h2>

      {entry ? (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', gap: '1.25rem', fontSize: '0.95rem', flexWrap: 'wrap', marginBottom: heures !== null ? '0.75rem' : 0 }}>
            <span><span style={{ color: 'var(--color-texte-doux)' }}>Arrivée </span><strong>{formatTime(entry.clock_in)}</strong></span>
            <span><span style={{ color: 'var(--color-texte-doux)' }}>Départ </span><strong>{formatTime(entry.clock_out)}</strong></span>
            {(entry.pause_min ?? 0) > 0 && (
              <span><span style={{ color: 'var(--color-texte-doux)' }}>Pause </span><strong>{entry.pause_min} min</strong></span>
            )}
          </div>

          {enCours && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--color-ydem-dark)', fontWeight: 600, fontSize: '0.88rem' }}>
              <Clock size={16} />
              Pointé — journée en cours
            </div>
          )}

          {aFini && heures !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#16a34a', fontWeight: 700, fontSize: '0.95rem' }}>
              <CheckCircle size={16} />
              {formatHeures(heures)} aujourd'hui
            </div>
          )}

          {entry.source === 'manuelle' && (
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', color: 'var(--color-alerte-orange)', fontWeight: 600 }}>
              ⚠ Saisie manuelle par le chef
            </p>
          )}
          {entry.corrected_at && (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: '#6b21a8', fontWeight: 600 }}>
              Pointage corrigé par le chef
            </p>
          )}
        </div>
      ) : (
        <div className="card" style={{ marginBottom: '1rem', textAlign: 'center', padding: '1.5rem' }}>
          <p style={{ margin: '0 0 0.25rem', fontWeight: 600 }}>Pas encore pointé aujourd'hui</p>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
            Le pointage se fait depuis la tablette du chantier.
          </p>
        </div>
      )}

      {/* Rappel tablette */}
      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', background: 'var(--color-ydem-light)', borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '1.25rem' }}>
        <Tablet size={18} color="var(--color-ydem-dark)" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-ydem-dark)' }}>
          Le pointage arrivée / départ se fait uniquement sur la <strong>tablette du chantier</strong>.
        </p>
      </div>

      {/* Checklist qualité de fin d'opération (si une opération est en cours) */}
      {opEnCours && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <h2 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: 0 }}>
              Ma checklist qualité
            </h2>
            <button
              onClick={() => setShowChecklist(c => !c)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-ydem)', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', fontWeight: 600 }}
            >
              <ClipboardList size={17} />
              {showChecklist ? 'Masquer' : 'Afficher'}
            </button>
          </div>

          {showChecklist && (
            <div className="card">
              <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
                Coche les points au fur et à mesure. Le chef revérifiera à la validation.
              </p>
              <ChecklistFinWidget
                operationId={opEnCours.id}
                operationType={opEnCours.type}
                isChef={false}
              />
            </div>
          )}
        </>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
