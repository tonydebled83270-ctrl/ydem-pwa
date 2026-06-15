import { useEffect, useState, useCallback } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, PHOTOS_OBLIGATOIRES, type OperationType } from '@/types'
import type { TimeEntry } from '@/types'
import { Loader, Clock, CheckCircle, Tablet, ChevronDown, ChevronUp, Camera, ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

/* ─── Helpers ──────────────────────────────────────────────── */

function todayStr() {
  return new Date().toISOString().split('T')[0]
}

function formatTime(t: string | null): string {
  return t ? t.substring(0, 5) : '—'
}

function calcHeures(e: Pick<TimeEntry, 'clock_in' | 'clock_out' | 'pause_min'>): number | null {
  if (!e.clock_in || !e.clock_out) return null
  const [ih, im] = e.clock_in.split(':').map(Number)
  const [oh, om] = e.clock_out.split(':').map(Number)
  return Math.max(0, (oh * 60 + om - ih * 60 - im - (e.pause_min ?? 0)) / 60)
}

function fmtH(h: number): string {
  const hh = Math.floor(h)
  const mm = Math.round((h % 1) * 60)
  return `${hh}h${mm.toString().padStart(2, '0')}`
}

function moisBornes(offset: 0 | -1): { debut: string; fin: string; label: string } {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + offset)
  const debut = d.toISOString().split('T')[0]
  const fin   = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0]
  const label = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return { debut, fin, label }
}

function jourCourt(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}

/* ─── Section "Mes heures du mois" ─────────────────────────── */

function MesHeuresMois({ userId, worksiteId }: { userId: string; worksiteId: string }) {
  const [moisOffset, setMoisOffset] = useState<0 | -1>(0)
  const [lignes,     setLignes]     = useState<TimeEntry[]>([])
  const [loading,    setLoading]    = useState(true)

  const { debut, fin, label } = moisBornes(moisOffset)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('timeentries')
      .select('*')
      .eq('user_id',    userId)
      .eq('worksite_id', worksiteId)
      .gte('date', debut)
      .lte('date', fin)
      .order('date', { ascending: true })
    setLignes((data ?? []) as TimeEntry[])
    setLoading(false)
  }, [userId, worksiteId, debut, fin])

  useEffect(() => { load() }, [load])

  const totalMois = lignes.reduce((s, e) => s + (calcHeures(e) ?? 0), 0)

  return (
    <div>
      {/* Sélecteur de mois */}
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.85rem' }}>
        {([-1, 0] as const).map(offset => {
          const { label: lbl } = moisBornes(offset)
          const active = moisOffset === offset
          return (
            <button key={offset} onClick={() => setMoisOffset(offset)}
              style={{
                flex: 1, padding: '0.5rem 0.75rem', borderRadius: '0.55rem', border: 'none',
                cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', textTransform: 'capitalize',
                background: active ? 'var(--color-ydem)'    : 'var(--color-fond)',
                color:      active ? '#fff'                 : 'var(--color-texte-doux)',
                boxShadow:  active ? '0 2px 6px rgba(63,160,214,0.25)' : 'none',
                transition: 'all 0.15s',
              }}
            >
              {lbl}
            </button>
          )
        })}
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
          <Loader size={22} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : lignes.length === 0 ? (
        <p style={{ textAlign: 'center', color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: '1rem 0' }}>
          Aucun pointage ce mois.
        </p>
      ) : (
        <>
          {/* Tableau des journées */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.85rem' }}>
            {lignes.map(e => {
              const h = calcHeures(e)
              return (
                <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.6rem 0.85rem', background: 'var(--color-fond)', borderRadius: '0.65rem', border: '1px solid var(--color-bordure)' }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, textTransform: 'capitalize' }}>
                      {jourCourt(e.date)}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>
                      {formatTime(e.clock_in)} → {formatTime(e.clock_out)}
                      {(e.pause_min ?? 0) > 0 && ` · pause ${e.pause_min} min`}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontWeight: 800, fontSize: '1rem', color: h !== null ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)' }}>
                      {h !== null ? fmtH(h) : '…'}
                    </span>
                    {(e.source === 'manuelle' || e.corrected_at) && (
                      <p style={{ margin: 0, fontSize: '0.65rem', color: 'var(--color-alerte-orange)', fontWeight: 700 }}>
                        {e.corrected_at ? 'Corrigé' : 'Manuel'}
                      </p>
                    )}
                    {e.validated_at && (
                      <p style={{ margin: 0, fontSize: '0.65rem', color: '#16a34a', fontWeight: 700 }}>Validé</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Total du mois */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem', background: 'var(--color-ydem-light)', borderRadius: '0.75rem', border: '1.5px solid var(--color-ydem)' }}>
            <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--color-ydem-dark)', textTransform: 'capitalize' }}>
              Total {label}
            </span>
            <span style={{ fontWeight: 800, fontSize: '1.3rem', color: 'var(--color-ydem-dark)' }}>
              {fmtH(totalMois)}
            </span>
          </div>
        </>
      )}
    </div>
  )
}

/* ─── Page principale ──────────────────────────────────────── */

export default function OperationPage() {
  const { worksite, operations, loading: wsLoading } = useWorksite()
  const { user } = useAuth()

  const [entry,           setEntry]           = useState<TimeEntry | null | undefined>(undefined)
  const [loading,         setLoading]         = useState(true)
  const [showHeures,      setShowHeures]      = useState(false)
  const [checklistFaite,  setChecklistFaite]  = useState<boolean | null>(null)
  const [nbPhotosMq,      setNbPhotosMq]      = useState(0)

  const navigate  = useNavigate()
  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null

  useEffect(() => {
    if (!worksite || !user) return
    setLoading(true)
    const today = todayStr()
    Promise.all([
      supabase.from('timeentries').select('*').eq('worksite_id', worksite.id).eq('user_id', user.id).eq('date', today).maybeSingle(),
      supabase.from('checklist_instances').select('id').eq('worksite_id', worksite.id).eq('date', today).limit(1),
      opEnCours
        ? supabase.from('photos').select('type').eq('operation_id', opEnCours.id)
        : Promise.resolve({ data: [] as { type: string }[] }),
    ]).then(([{ data: te }, { data: cl }, { data: ph }]) => {
      setEntry(te as TimeEntry | null)
      setChecklistFaite((cl ?? []).length > 0)
      if (opEnCours) {
        const obligos = PHOTOS_OBLIGATOIRES[opEnCours.type as OperationType] ?? []
        const typesDone = new Set((ph ?? []).map(p => p.type))
        setNbPhotosMq(obligos.filter(o => !typesDone.has(o.type)).length)
      }
      setLoading(false)
    })
  }, [worksite, user, opEnCours?.id])

  const heures  = entry ? calcHeures(entry) : null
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
            {opEnCours.custom_label ?? OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type}
          </p>
          {opEnCours.planned_hours != null && (
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
              Objectif : {opEnCours.planned_hours}h
            </p>
          )}
          {/* Statut checklist du matin */}
          <div style={{ marginTop: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.4rem 0.65rem', borderRadius: '0.45rem', background: checklistFaite ? '#dcfce7' : checklistFaite === false ? '#fff7ed' : 'transparent' }}>
            {checklistFaite === true && <><CheckCircle size={14} color="#16a34a" /><span style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 600 }}>Checklist du matin validée par le chef</span></>}
            {checklistFaite === false && <><Clock size={14} color="#c2410c" /><span style={{ fontSize: '0.75rem', color: '#9a3412', fontWeight: 600 }}>Checklist du matin en attente</span></>}
          </div>
        </div>
      ) : (
        <div className="card" style={{ marginBottom: '1rem', textAlign: 'center', padding: '1.5rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0 }}>Aucune opération en cours pour l'instant.</p>
        </div>
      )}

      {/* Alerte photos obligatoires manquantes */}
      {opEnCours && nbPhotosMq > 0 && (
        <button
          onClick={() => navigate('/operateur/photos')}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: '0.65rem',
            background: '#fff7ed', border: '2px solid #fb923c', borderRadius: '0.75rem',
            padding: '0.85rem 1rem', cursor: 'pointer', marginBottom: '1rem', textAlign: 'left',
            boxSizing: 'border-box',
          }}
        >
          <Camera size={20} color="#ea580c" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#9a3412' }}>
              {nbPhotosMq} photo{nbPhotosMq > 1 ? 's' : ''} obligatoire{nbPhotosMq > 1 ? 's' : ''} manquante{nbPhotosMq > 1 ? 's' : ''}
            </p>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#c2410c' }}>
              Le chef ne peut pas valider l'opération sans elles
            </p>
          </div>
          <ChevronRight size={16} color="#ea580c" style={{ flexShrink: 0 }} />
        </button>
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
              <Clock size={16} /> Pointé — journée en cours
            </div>
          )}
          {aFini && heures !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#16a34a', fontWeight: 700, fontSize: '0.95rem' }}>
              <CheckCircle size={16} /> {fmtH(heures)} aujourd'hui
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

      {/* ── Mes heures du mois ── */}
      {worksite && user && (
        <div className="card" style={{ marginBottom: '1.25rem', padding: 0, overflow: 'hidden' }}>
          <button
            onClick={() => setShowHeures(v => !v)}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              width: '100%', padding: '0.9rem 1rem', background: 'none', border: 'none',
              cursor: 'pointer', textAlign: 'left',
            }}
          >
            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-texte)' }}>
              Mes heures du mois
            </span>
            {showHeures
              ? <ChevronUp size={18} color="var(--color-texte-doux)" />
              : <ChevronDown size={18} color="var(--color-texte-doux)" />
            }
          </button>
          {showHeures && (
            <div style={{ padding: '0 1rem 1rem' }}>
              <MesHeuresMois userId={user.id} worksiteId={worksite.id} />
            </div>
          )}
        </div>
      )}


      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
