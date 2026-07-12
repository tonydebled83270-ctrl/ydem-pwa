import { useState, useEffect, useCallback } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type OperationType, type Operation, ABSENCE_LABELS } from '@/types'
import type { User, TimeEntry, Worksite, Absence } from '@/types'
import {
  LogIn, LogOut as LogOutIcon, Plus, CheckCircle, Loader, Edit2, AlertCircle,
  ChevronLeft, ChevronRight, BarChart2, CalendarDays, Calendar,
  MapPin, ChevronsUpDown, Check, AlertTriangle as AlertIcon, ClipboardList, Users,
  UserX, PlusCircle,
} from 'lucide-react'
import ChecklistDebutModal from '@/components/ChecklistDebutModal'

/* ─── Utilitaires ─────────────────────────────────────────── */

function calcHeures(e: Pick<TimeEntry, 'clock_in' | 'clock_out' | 'pause_min'>): number | null {
  if (!e.clock_in || !e.clock_out) return null
  const [iH, iM] = e.clock_in.split(':').map(Number)
  const [oH, oM] = e.clock_out.split(':').map(Number)
  return Math.max(0, (oH * 60 + oM - iH * 60 - iM - (e.pause_min ?? 0)) / 60)
}

function fmt(t: string | null | undefined): string {
  return t ? t.substring(0, 5) : '—'
}

function fmtH(h: number): string {
  return `${Math.floor(h)}h${Math.round((h % 1) * 60).toString().padStart(2, '0')}`
}

function todayStr(): string {
  return new Date().toISOString().split('T')[0]
}

function nowHHMM(): string {
  const n = new Date()
  return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`
}

function labelDate(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
  })
}

function formatDateHeure(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
    + ' à '
    + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function prevDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() - 1)
  return d.toISOString().split('T')[0]
}

function nextDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00')
  d.setDate(d.getDate() + 1)
  return d.toISOString().split('T')[0]
}

/* ─── Modale saisie manuelle / correction ─────────────────── */

function EntryModal({ op, entry, onSave, onCancel, saving }: {
  op: User
  entry: TimeEntry | null
  onSave: (d: { ci: string; co: string | null; pause: number; reason: string }) => void
  onCancel: () => void
  saving: boolean
}) {
  const isNew = entry === null
  const [ci,     setCi]     = useState(entry?.clock_in?.substring(0, 5)  ?? '')
  const [co,     setCo]     = useState(entry?.clock_out?.substring(0, 5) ?? '')
  const [pause,  setPause]  = useState(String(entry?.pause_min ?? 0))
  const [reason, setReason] = useState('')
  const [err,    setErr]    = useState('')

  const inp: React.CSSProperties = {
    width: '100%', padding: '0.65rem 0.75rem', fontSize: '1rem',
    border: '1.5px solid var(--color-bordure)', borderRadius: '0.5rem',
    background: 'var(--color-fond)', color: 'var(--color-texte)', outline: 'none', boxSizing: 'border-box',
  }

  function save() {
    if (!ci)     { setErr("Heure d'arrivée requise."); return }
    if (!reason) { setErr('Motif requis.'); return }
    setErr('')
    onSave({ ci: ci + ':00', co: co ? co + ':00' : null, pause: parseInt(pause) || 0, reason })
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end' }}>
      <div style={{ background: 'var(--color-surface)', width: '100%', borderRadius: '1.25rem 1.25rem 0 0', padding: '1.75rem 1.5rem 2.5rem', maxHeight: '92vh', overflowY: 'auto' }}>
        <p style={{ margin: '0 0 0.1rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          {isNew ? 'Saisie manuelle' : 'Corriger le pointage'}
        </p>
        <h2 style={{ margin: '0 0 1.5rem', fontSize: '1.2rem', fontWeight: 700 }}>{op.name}</h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
          <div>
            <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>ARRIVÉE *</p>
            <input type="time" value={ci} onChange={e => setCi(e.target.value)} style={inp} />
          </div>
          <div>
            <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>DÉPART</p>
            <input type="time" value={co} onChange={e => setCo(e.target.value)} style={inp} />
          </div>
        </div>

        <div style={{ marginBottom: '1rem' }}>
          <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>PAUSE (minutes)</p>
          <input type="number" min="0" step="15" value={pause} onChange={e => setPause(e.target.value)} style={inp} />
        </div>

        <div style={{ marginBottom: '1.5rem' }}>
          <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>
            {isNew ? 'MOTIF (saisie manuelle) *' : 'MOTIF DE LA CORRECTION *'}
          </p>
          <input type="text" value={reason} onChange={e => setReason(e.target.value)}
            placeholder={isNew ? 'Ex : tablette HS' : 'Ex : erreur de saisie'} style={inp} />
        </div>

        {err && <p style={{ color: 'var(--color-alerte-rouge)', margin: '-0.75rem 0 1rem', fontSize: '0.85rem' }}>{err}</p>}

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn btn-secondary btn-lg" style={{ flex: 1 }} onClick={onCancel} disabled={saving}>Annuler</button>
          <button className="btn btn-primary btn-lg" style={{ flex: 2 }} onClick={save} disabled={saving}>
            {saving ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ─── Modale affectation chantier ─────────────────────────── */

function AffecterModal({ op, worksites, activeOps, onSave, onCancel, saving }: {
  op: User
  worksites: Worksite[]
  activeOps: { id: string; worksite_id: string; type: string }[]
  onSave: (wsId: string) => void
  onCancel: () => void
  saving: boolean
}) {
  const [selected, setSelected] = useState<string | null>(op.current_worksite_id ?? null)

  function opEnCoursLabel(wsId: string): string | null {
    const op = activeOps.find(o => o.worksite_id === wsId)
    if (!op) return null
    return op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type
  }

  const hasActiveOp = (wsId: string) => activeOps.some(o => o.worksite_id === wsId)
  const canSave = selected !== null && hasActiveOp(selected) && selected !== op.current_worksite_id

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end' }}>
      <div style={{ background: 'var(--color-surface)', width: '100%', borderRadius: '1.25rem 1.25rem 0 0', padding: '1.75rem 1.5rem 2.5rem', maxHeight: '85vh', overflowY: 'auto' }}>
        <p style={{ margin: '0 0 0.1rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Affecter à un chantier
        </p>
        <h2 style={{ margin: '0 0 1.25rem', fontSize: '1.15rem', fontWeight: 700 }}>{op.name}</h2>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
          {worksites.map(ws => {
            const opLabel  = opEnCoursLabel(ws.id)
            const hasOp    = !!opLabel
            const isActive = selected === ws.id
            const isCurrent = op.current_worksite_id === ws.id

            return (
              <button key={ws.id}
                onClick={() => hasOp && setSelected(ws.id)}
                disabled={!hasOp}
                style={{
                  display: 'flex', alignItems: 'center', gap: '0.75rem',
                  padding: '0.85rem 1rem', borderRadius: '0.75rem', border: 'none', textAlign: 'left', cursor: hasOp ? 'pointer' : 'not-allowed',
                  background: isActive ? 'var(--color-ydem-light)' : 'var(--color-fond)',
                  outline: isActive ? '2px solid var(--color-ydem)' : 'none',
                  opacity: hasOp ? 1 : 0.5,
                }}
              >
                <div style={{ flexShrink: 0, width: '1.4rem', display: 'flex', justifyContent: 'center' }}>
                  {isActive ? <Check size={18} color="var(--color-ydem)" /> : <MapPin size={16} color="var(--color-texte-doux)" />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 700, color: 'var(--color-texte)' }}>{ws.name}</p>
                    {isCurrent && (
                      <span style={{ fontSize: '0.65rem', fontWeight: 700, background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>
                        Actuel
                      </span>
                    )}
                  </div>
                  {ws.client && (
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>{ws.client}</p>
                  )}
                  {hasOp ? (
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--color-ydem-dark)', fontWeight: 600 }}>
                      ▶ {opLabel} en cours
                    </p>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.25rem' }}>
                      <AlertIcon size={13} color="#d97706" />
                      <p style={{ margin: 0, fontSize: '0.75rem', color: '#d97706', fontWeight: 600 }}>
                        Aucune opération ouverte — affectation impossible
                      </p>
                    </div>
                  )}
                </div>
              </button>
            )
          })}
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn btn-secondary btn-lg" style={{ flex: 1 }} onClick={onCancel} disabled={saving}>
            Annuler
          </button>
          <button className="btn btn-primary btn-lg" style={{ flex: 2 }} onClick={() => selected && onSave(selected)} disabled={!canSave || saving}>
            {saving ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : 'Affecter'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ─── Modale absence ───────────────────────────────────────── */

const ABSENCE_OPTIONS: { value: string; label: string }[] = [
  { value: 'maladie',   label: 'Maladie' },
  { value: 'conge',     label: 'Congé' },
  { value: 'formation', label: 'Formation' },
  { value: 'autre',     label: 'Autre' },
]

function AbsenceModal({ op, onSave, onCancel, saving }: {
  op: User
  onSave: (type: string, note: string) => void
  onCancel: () => void
  saving: boolean
}) {
  const [type, setType] = useState('maladie')
  const [note, setNote] = useState('')

  const inp: React.CSSProperties = {
    width: '100%', padding: '0.65rem 0.75rem', fontSize: '1rem',
    border: '1.5px solid var(--color-bordure)', borderRadius: '0.5rem',
    background: 'var(--color-fond)', color: 'var(--color-texte)', outline: 'none', boxSizing: 'border-box',
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end' }}>
      <div style={{ background: 'var(--color-surface)', width: '100%', borderRadius: '1.25rem 1.25rem 0 0', padding: '1.75rem 1.5rem 2.5rem', maxHeight: '80vh', overflowY: 'auto' }}>
        <p style={{ margin: '0 0 0.1rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Enregistrer une absence
        </p>
        <h2 style={{ margin: '0 0 1.25rem', fontSize: '1.2rem', fontWeight: 700 }}>{op.name}</h2>

        <p style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>TYPE D'ABSENCE</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1.25rem' }}>
          {ABSENCE_OPTIONS.map(o => (
            <button key={o.value} onClick={() => setType(o.value)}
              style={{
                padding: '0.8rem 0.75rem', borderRadius: '0.65rem', border: '2px solid',
                borderColor: type === o.value ? 'var(--color-ydem)' : 'var(--color-bordure)',
                background:  type === o.value ? 'var(--color-ydem-light)' : 'var(--color-fond)',
                color:       type === o.value ? 'var(--color-ydem-dark)' : 'var(--color-texte)',
                fontWeight: type === o.value ? 700 : 500, fontSize: '0.9rem', cursor: 'pointer',
              }}>
              {o.label}
            </button>
          ))}
        </div>

        <div style={{ marginBottom: '1.5rem' }}>
          <p style={{ margin: '0 0 0.3rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>NOTE (optionnel)</p>
          <input type="text" value={note} onChange={e => setNote(e.target.value)}
            placeholder="Ex : arrêt médical jusqu'au 15/07" style={inp} />
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <button className="btn btn-secondary btn-lg" style={{ flex: 1 }} onClick={onCancel} disabled={saving}>Annuler</button>
          <button
            onClick={() => onSave(type, note)} disabled={saving}
            style={{ flex: 2, padding: '0.85rem', borderRadius: '0.65rem', background: '#dc2626', color: '#fff', border: 'none', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
            {saving
              ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
              : <><UserX size={16} /> Confirmer l'absence</>}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ─── Récap heures par opération ──────────────────────────── */

type LigneRecap = {
  label:   string
  total:   number
  planned: number | null
  status:  string
}

function voyant(total: number, planned: number | null): { color: string; bg: string; border: string; label: string } | null {
  if (!planned) return null
  const pct = total / planned
  if (pct <= 1)    return { color: '#14532d', bg: '#dcfce7', border: '#16a34a', label: `${Math.round(pct * 100)} %` }
  if (pct <= 1.15) return { color: '#92400e', bg: '#fff7ed', border: '#fb923c', label: `+${Math.round((pct - 1) * 100)} %` }
  return             { color: '#7f1d1d', bg: '#fee2e2', border: '#f87171', label: `+${Math.round((pct - 1) * 100)} %` }
}

function RecapSection({ worksiteId, operations }: { worksiteId: string; operations: Operation[] }) {
  const [lignes,  setLignes]  = useState<LigneRecap[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      setLoading(true)
      const { data } = await supabase
        .from('timeentries')
        .select('operation_id, clock_in, clock_out, pause_min')
        .eq('worksite_id', worksiteId)

      const totaux = new Map<string | null, number>()
      for (const e of data ?? []) {
        if (!e.clock_in || !e.clock_out) continue
        const h = calcHeures(e as Pick<TimeEntry, 'clock_in' | 'clock_out' | 'pause_min'>)
        if (h === null) continue
        const k = (e.operation_id as string | null) ?? null
        totaux.set(k, (totaux.get(k) ?? 0) + h)
      }

      const result: LigneRecap[] = operations.map(op => ({
        label:   op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type,
        total:   totaux.get(op.id) ?? 0,
        planned: op.planned_hours ?? null,
        status:  op.status,
      }))

      const sansOp = totaux.get(null) ?? 0
      if (sansOp > 0) result.push({ label: 'Sans opération', total: sansOp, planned: null, status: 'a_venir' })

      setLignes(result)
      setLoading(false)
    }
    load()
  }, [worksiteId, operations])

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '2rem' }}>
      <Loader size={24} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  const totalGeneral   = lignes.reduce((s, l) => s + l.total, 0)
  const plannedGeneral = lignes.reduce((s, l) => s + (l.planned ?? 0), 0)

  const STATUT_BADGE: Record<string, { label: string; color: string; bg: string }> = {
    terminee: { label: 'Terminée', color: '#16a34a', bg: '#dcfce7' },
    en_cours: { label: 'En cours', color: '#1e7aad', bg: '#e8f4fc' },
    a_venir:  { label: 'À venir',  color: '#6b7f8f', bg: '#f1f5f9' },
  }

  return (
    <div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1rem' }}>
        {lignes.map((l, i) => {
          const badge = STATUT_BADGE[l.status]
          const v     = voyant(l.total, l.planned)
          const pct   = l.planned ? Math.min(l.total / l.planned, 1) : 0

          return (
            <div key={i} className="card" style={{ padding: '0.9rem 1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: l.planned ? '0.55rem' : 0 }}>
                {v && (
                  <div style={{ width: '2.8rem', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: v.bg, border: `1.5px solid ${v.border}`, borderRadius: '0.4rem', padding: '0.2rem 0.3rem' }}>
                    <span style={{ fontSize: '0.65rem', fontWeight: 800, color: v.color, whiteSpace: 'nowrap' }}>{v.label}</span>
                  </div>
                )}
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>{l.label}</p>
                  {badge && (
                    <span style={{ fontSize: '0.65rem', fontWeight: 700, background: badge.bg, color: badge.color, borderRadius: '999px', padding: '0.05rem 0.4rem', display: 'inline-block', marginTop: '0.1rem' }}>
                      {badge.label}
                    </span>
                  )}
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <span style={{ fontWeight: 800, fontSize: '1.15rem', color: l.total > 0 ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)' }}>
                    {l.total > 0 ? fmtH(l.total) : '—'}
                  </span>
                  {l.planned && (
                    <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>
                      / {fmtH(l.planned)} prévu
                    </p>
                  )}
                </div>
              </div>

              {l.planned && l.planned > 0 && (
                <div style={{ height: '5px', borderRadius: '999px', background: 'var(--color-fond)', overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', width: `${Math.min(pct * 100, 100)}%`, borderRadius: '999px',
                    background: v ? v.border : 'var(--color-ydem)', transition: 'width 0.4s ease',
                  }} />
                </div>
              )}
            </div>
          )
        })}
      </div>

      {totalGeneral > 0 && (
        <div style={{ padding: '1rem 1.25rem', background: 'var(--color-ydem-light)', borderRadius: '0.75rem', border: '1.5px solid var(--color-ydem)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-ydem-dark)' }}>Total chantier</span>
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontWeight: 800, fontSize: '1.4rem', color: 'var(--color-ydem-dark)' }}>{fmtH(totalGeneral)}</span>
              {plannedGeneral > 0 && (
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-ydem-dark)', opacity: 0.7 }}>
                  / {fmtH(plannedGeneral)} prévu
                </p>
              )}
            </div>
          </div>
          {plannedGeneral > 0 && (
            <div style={{ marginTop: '0.65rem', height: '6px', borderRadius: '999px', background: 'rgba(0,0,0,0.1)', overflow: 'hidden' }}>
              <div style={{
                height: '100%', width: `${Math.min((totalGeneral / plannedGeneral) * 100, 100)}%`,
                borderRadius: '999px', background: 'var(--color-ydem-dark)', transition: 'width 0.4s ease',
              }} />
            </div>
          )}
        </div>
      )}

      {totalGeneral === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0 }}>Aucune heure enregistrée pour ce chantier.</p>
        </div>
      )}
    </div>
  )
}

/* ─── Vue mensuelle équipe ─────────────────────────────────── */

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
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short',
  })
}

function LigneHoraire({ e, operateurs }: { e: TimeEntry; operateurs: User[] }) {
  const h              = calcHeures(e)
  const correctedByName = e.corrected_by ? (operateurs.find(u => u.id === e.corrected_by)?.name ?? 'Chef') : null

  return (
    <div style={{ background: 'var(--color-fond)', borderRadius: '0.45rem', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.65rem' }}>
        <span style={{ flex: 1, fontSize: '0.82rem', fontWeight: 600, textTransform: 'capitalize' }}>
          {jourCourt(e.date)}
        </span>
        <span style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
          {e.clock_in?.substring(0, 5)} → {e.clock_out?.substring(0, 5) ?? '…'}
        </span>
        {(e.pause_min ?? 0) > 0 && (
          <span style={{ fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>pause {e.pause_min}min</span>
        )}
        <span style={{ fontWeight: 700, fontSize: '0.9rem', color: h !== null ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)', minWidth: '3.2rem', textAlign: 'right' }}>
          {h !== null ? fmtH(h) : '—'}
        </span>
        {e.corrected_at && <span style={{ fontSize: '0.65rem', color: '#6b21a8', fontWeight: 700, background: '#faf5ff', borderRadius: '3px', padding: '0.05rem 0.3rem' }}>Modifié</span>}
        {e.source === 'manuelle' && !e.corrected_at && <span style={{ fontSize: '0.65rem', color: 'var(--color-alerte-orange)', fontWeight: 700, background: '#fff7ed', borderRadius: '3px', padding: '0.05rem 0.3rem' }}>Manuel</span>}
        {e.validated_at && <CheckCircle size={13} color="#16a34a" />}
      </div>
      {(e.corrected_at || e.source === 'manuelle') && (
        <div style={{ padding: '0.25rem 0.65rem 0.4rem', borderTop: '1px solid rgba(0,0,0,0.05)', background: e.corrected_at ? '#faf5ff' : '#fff7ed' }}>
          <p style={{ margin: 0, fontSize: '0.7rem', color: e.corrected_at ? '#6b21a8' : '#c2410c', fontWeight: 600 }}>
            {e.corrected_at
              ? `Corrigé par ${correctedByName ?? 'Chef'} — ${formatDateHeure(e.corrected_at)}`
              : `Saisie manuelle${correctedByName ? ` par ${correctedByName}` : ''}`
            }
          </p>
          {e.correction_reason && (
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>
              Motif : {e.correction_reason}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function VueMensuelle({ worksiteId, operateurs }: { worksiteId: string; operateurs: User[] }) {
  const [moisOffset, setMoisOffset] = useState<0 | -1>(0)
  const [vue,        setVue]        = useState<'jour' | 'personne'>('jour')
  const [entries,    setEntries]    = useState<TimeEntry[]>([])
  const [loading,    setLoading]    = useState(true)
  const [ouvertId,   setOuvertId]   = useState<string | null>(null)

  const { debut, fin, label } = moisBornes(moisOffset)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('timeentries')
      .select('user_id,worksite_id,operation_id,date,clock_in,clock_out,pause_min,source,corrected_by,corrected_at,correction_reason,validated_at')
      .eq('worksite_id', worksiteId)
      .gte('date', debut)
      .lte('date', fin)
      .order('date', { ascending: true })
    setEntries((data ?? []) as TimeEntry[])
    setLoading(false)
  }, [worksiteId, debut, fin])

  useEffect(() => { load() }, [load])

  const totalMois = entries.reduce((s, e) => s + (calcHeures(e) ?? 0), 0)

  const parDate = new Map<string, TimeEntry[]>()
  for (const e of entries) {
    const liste = parDate.get(e.date) ?? []
    liste.push(e)
    parDate.set(e.date, liste)
  }
  const dates = [...parDate.keys()].sort()

  const parUser = new Map<string, TimeEntry[]>()
  for (const e of entries) {
    const liste = parUser.get(e.user_id) ?? []
    liste.push(e)
    parUser.set(e.user_id, liste)
  }
  const usersActifs = operateurs.filter(u => parUser.has(u.id))

  const nomOp  = (uid: string) => operateurs.find(u => u.id === uid)?.name    ?? 'Inconnu'
  const initOp = (uid: string) => operateurs.find(u => u.id === uid)?.initials ?? '?'

  return (
    <div>
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
        {([-1, 0] as const).map(offset => {
          const { label: lbl } = moisBornes(offset)
          const active = moisOffset === offset
          return (
            <button key={offset} onClick={() => setMoisOffset(offset)}
              style={{
                flex: 1, padding: '0.6rem 0.75rem', borderRadius: '0.6rem', border: 'none',
                cursor: 'pointer', fontWeight: 700, fontSize: '0.85rem', textTransform: 'capitalize',
                background: active ? 'var(--color-ydem)'    : 'var(--color-surface)',
                color:      active ? '#fff'                 : 'var(--color-texte-doux)',
                boxShadow:  active ? '0 2px 8px rgba(63,160,214,0.3)' : 'none',
                transition: 'all 0.15s',
              }}
            >
              {lbl}
            </button>
          )
        })}
      </div>

      <div style={{ display: 'flex', background: 'var(--color-fond)', borderRadius: '0.55rem', padding: '0.2rem', marginBottom: '1rem', gap: '0.2rem' }}>
        {([
          { id: 'jour',     label: 'Par jour' },
          { id: 'personne', label: 'Par personne' },
        ] as const).map(v => (
          <button key={v.id} onClick={() => { setVue(v.id); setOuvertId(null) }}
            style={{
              flex: 1, padding: '0.5rem', borderRadius: '0.4rem', border: 'none',
              cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem',
              background: vue === v.id ? 'var(--color-surface)' : 'transparent',
              color:      vue === v.id ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              boxShadow:  vue === v.id ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
              transition: 'all 0.12s',
            }}
          >
            {v.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
          <Loader size={24} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>

      ) : entries.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0 }}>Aucun pointage ce mois.</p>
        </div>

      ) : vue === 'jour' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem' }}>
          {dates.map(date => {
            const lignes    = parDate.get(date)!
            const totalJour = lignes.reduce((s, e) => s + (calcHeures(e) ?? 0), 0)
            return (
              <div key={date} className="card" style={{ padding: '0.85rem 1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', textTransform: 'capitalize' }}>
                    {jourCourt(date)}
                  </span>
                  <span style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--color-ydem-dark)' }}>
                    {fmtH(totalJour)} équipe
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {lignes.map(e => (
                    <div key={e.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0.5rem', background: 'var(--color-fond)', borderRadius: '0.45rem' }}>
                      <div style={{ width: '1.7rem', height: '1.7rem', borderRadius: '50%', flexShrink: 0, background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.62rem', fontWeight: 700 }}>
                        {initOp(e.user_id)}
                      </div>
                      <span style={{ flex: 1, fontSize: '0.82rem', fontWeight: 500 }}>{nomOp(e.user_id)}</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
                        {e.clock_in?.substring(0,5)} → {e.clock_out?.substring(0,5) ?? '…'}
                      </span>
                      {(e.pause_min ?? 0) > 0 && <span style={{ fontSize: '0.68rem', color: 'var(--color-texte-doux)' }}>p.{e.pause_min}</span>}
                      <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--color-texte)', minWidth: '3rem', textAlign: 'right' }}>
                        {calcHeures(e) !== null ? fmtH(calcHeures(e)!) : '—'}
                      </span>
                      {e.corrected_at && <span style={{ fontSize: '0.58rem', color: '#6b21a8', fontWeight: 700 }}>COR</span>}
                      {e.source === 'manuelle' && !e.corrected_at && <span style={{ fontSize: '0.58rem', color: 'var(--color-alerte-orange)', fontWeight: 700 }}>MAN</span>}
                      {e.validated_at && <CheckCircle size={12} color="#16a34a" />}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>

      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
          {usersActifs.map(op => {
            const lignes  = parUser.get(op.id) ?? []
            const totalOp = lignes.reduce((s, e) => s + (calcHeures(e) ?? 0), 0)
            const ouvert  = ouvertId === op.id
            // count unique dates (multi-segment = multiple entries per day)
            const nbJours = new Set(lignes.map(e => e.date)).size
            return (
              <div key={op.id} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <button
                  onClick={() => setOuvertId(ouvert ? null : op.id)}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', width: '100%', padding: '0.9rem 1rem', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
                >
                  <div style={{ width: '2.4rem', height: '2.4rem', borderRadius: '50%', flexShrink: 0, background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.78rem', fontWeight: 700 }}>
                    {op.initials}
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{op.name}</p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
                      {nbJours} jour{nbJours > 1 ? 's' : ''} travaillé{nbJours > 1 ? 's' : ''}
                    </p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ margin: 0, fontWeight: 800, fontSize: '1.15rem', color: 'var(--color-ydem-dark)' }}>{fmtH(totalOp)}</p>
                    <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)', textTransform: 'capitalize' }}>{label}</p>
                  </div>
                  <ChevronRight size={18} color="var(--color-texte-doux)" style={{ flexShrink: 0, transform: ouvert ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
                </button>

                {ouvert && (
                  <div style={{ borderTop: '1px solid var(--color-bordure)', padding: '0.65rem 0.85rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {lignes.map(e => <LigneHoraire key={e.id} e={e} operateurs={operateurs} />)}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.35rem', borderTop: '1px solid var(--color-bordure)', marginTop: '0.15rem' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                        Total : {fmtH(totalOp)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {entries.length > 0 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.25rem', background: 'var(--color-ydem-light)', borderRadius: '0.75rem', border: '1.5px solid var(--color-ydem)' }}>
          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-ydem-dark)', textTransform: 'capitalize' }}>
            Total {label}
          </span>
          <span style={{ fontWeight: 800, fontSize: '1.4rem', color: 'var(--color-ydem-dark)' }}>
            {fmtH(totalMois)}
          </span>
        </div>
      )}
    </div>
  )
}

/* ─── Page principale ────────────────────────────────────── */

type Modal =
  | { kind: 'manuel';   op: User }
  | { kind: 'corriger'; op: User; entry: TimeEntry }

type ActiveOp = { id: string; worksite_id: string; type: string; custom_label: string | null }

export default function EquipePage() {
  const { worksite, operations, loading: wsLoading } = useWorksite()
  const { user: chef } = useAuth()

  const [dateSel,       setDateSel]       = useState(todayStr())
  const [onglet,        setOnglet]        = useState<'feuille' | 'mois' | 'recap'>('feuille')
  const [operateurs,    setOperateurs]    = useState<User[]>([])
  const [entries,       setEntries]       = useState<TimeEntry[]>([])
  const [absences,      setAbsences]      = useState<Absence[]>([])
  const [initLoad,      setInitLoad]      = useState(true)
  const [erreur,        setErreur]        = useState('')
  const [feuilleOk,     setFeuilleOk]     = useState(false)
  const [modal,         setModal]         = useState<Modal | null>(null)
  const [modalSaving,   setModalSaving]   = useState(false)
  const [allWorksites,  setAllWorksites]  = useState<Worksite[]>([])
  const [activeOps,     setActiveOps]     = useState<ActiveOp[]>([])
  const [affectModal,      setAffectModal]      = useState<{ op: User } | null>(null)
  const [affectSaving,     setAffectSaving]     = useState(false)
  const [absenceModal,     setAbsenceModal]     = useState<{ op: User } | null>(null)
  const [absenceSaving,    setAbsenceSaving]    = useState(false)
  const [checklistFaite,   setChecklistFaite]   = useState<boolean | null>(null)
  const [showChecklist,    setShowChecklist]    = useState(false)

  const [departEntryId, setDepartEntryId] = useState<string | null>(null)
  const [departOut,     setDepartOut]     = useState('')
  const [departPause,   setDepartPause]   = useState('0')
  const [departSaving,  setDepartSaving]  = useState(false)
  const [departAlerte,  setDepartAlerte]  = useState<{ entryId: string; clockIn: string; duree: string } | null>(null)
  const [savingArr,     setSavingArr]     = useState<string | null>(null)
  const [savingAll,     setSavingAll]     = useState(false)
  const [confirmTousPresents, setConfirmTousPresents] = useState(false)
  const [confirmFeuille,      setConfirmFeuille]      = useState(false)

  const isToday   = dateSel === todayStr()
  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null

  /* ── Helpers multi-segment ── */
  function getEntriesForUser(uid: string): TimeEntry[] {
    return entries.filter(e => e.user_id === uid)
  }
  function getActiveEntry(uid: string): TimeEntry | null {
    return entries.find(e => e.user_id === uid && !e.clock_out) ?? null
  }
  function getAbsence(uid: string): Absence | null {
    return absences.find(a => a.user_id === uid) ?? null
  }

  function activeOpForWs(wsId: string): ActiveOp | null {
    return activeOps.find(o => o.worksite_id === wsId) ?? null
  }
  function wsOfOp(op: User): string {
    return op.current_worksite_id ?? worksite?.id ?? ''
  }

  const refresh = useCallback(async (showSpinner = false) => {
    if (!worksite) return
    if (showSpinner) setInitLoad(true)
    setErreur('')

    const today = todayStr()
    const [{ data: users }, { data: te, error: teErr }, { data: wsList }, { data: opsList }, { data: clInst }, { data: absData }] = await Promise.all([
      supabase.from('users').select('id,name,initials,role,current_worksite_id,assigned_chef_id').in('role', ['operator', 'chef']).or('archived.is.null,archived.eq.false').neq('is_demo', true).neq('ghost_worker', true).order('name'),
      supabase.from('timeentries').select('id,user_id,worksite_id,operation_id,date,clock_in,clock_out,pause_min,source,corrected_by,corrected_at').eq('date', dateSel).eq('worksite_id', worksite.id),
      supabase.from('worksites').select('id, name, client, status').neq('status', 'termine').order('created_at', { ascending: false }),
      supabase.from('operations').select('id, worksite_id, type, status, custom_label').eq('status', 'en_cours'),
      supabase.from('checklist_instances').select('id').eq('worksite_id', worksite.id).eq('date', today).limit(1),
      supabase.from('absences').select('*').eq('worksite_id', worksite.id).eq('date', dateSel),
    ])

    if (teErr) setErreur('Impossible de charger les pointages : ' + teErr.message)

    const usersData  = (users ?? []) as User[]
    const allEntries = (te ?? []) as TimeEntry[]
    const userIds    = new Set(usersData.map(u => u.id))
    const list       = allEntries.filter(e => userIds.has(e.user_id))

    setOperateurs(usersData.filter(u => !u.current_worksite_id || u.current_worksite_id === worksite!.id))
    setEntries(list)
    setAbsences((absData ?? []) as Absence[])
    setAllWorksites((wsList ?? []) as Worksite[])
    setActiveOps((opsList ?? []) as ActiveOp[])
    setChecklistFaite((clInst ?? []).length > 0)
    setFeuilleOk(list.length > 0 && list.every(e => !!e.validated_at))
    setInitLoad(false)
  }, [worksite, dateSel])

  useEffect(() => { refresh(true) }, [refresh])
  useEffect(() => { setDepartEntryId(null) }, [dateSel])

  /* ── Pointer arrivée ── */
  async function arrivee(op: User) {
    if (!isToday) return
    const opWsId  = wsOfOp(op)
    const opActif = activeOpForWs(opWsId)

    if (!opWsId) { setErreur(`${op.name} n'est affecté à aucun chantier.`); return }
    if (!opActif) {
      setErreur(`Impossible de pointer ${op.name} : aucune opération en cours. Ouvrez d'abord une opération.`)
      return
    }

    setSavingArr(op.id)
    setErreur('')
    const { error } = await supabase.from('timeentries').insert({
      user_id:      op.id,
      worksite_id:  opWsId,
      operation_id: opActif.id,
      date:         dateSel,
      clock_in:     nowHHMM() + ':00',
      source:       'tablette',
    })
    setSavingArr(null)
    if (error) { setErreur('Arrivée impossible : ' + error.message); return }
    await refresh()
  }

  /* ── Pointer toute l'équipe ── */
  async function executerTousPresents() {
    if (!isToday || checklistFaite === false) return
    setSavingAll(true)
    setErreur('')
    setConfirmTousPresents(false)
    const heure = nowHHMM() + ':00'
    const sansPointage = operateurs.filter(op => getEntriesForUser(op.id).length === 0 && !getAbsence(op.id))
    await Promise.all(sansPointage.map(async op => {
      const opWsId  = wsOfOp(op)
      const opActif = activeOpForWs(opWsId)
      if (!opWsId || !opActif) return
      await supabase.from('timeentries').insert({
        user_id: op.id, worksite_id: opWsId, operation_id: opActif.id,
        date: dateSel, clock_in: heure, source: 'tablette',
      })
    }))
    setSavingAll(false)
    await refresh()
  }

  /* ── Affecter à un chantier ── */
  async function affecter(wsId: string) {
    if (!affectModal || affectSaving) return
    const op = affectModal.op
    setAffectSaving(true)
    const { error } = await supabase.from('users').update({ current_worksite_id: wsId }).eq('id', op.id)
    setAffectSaving(false)
    if (error) { setErreur('Affectation impossible : ' + error.message); return }
    setAffectModal(null)
    await refresh()
  }

  /* ── Absence ── */
  async function marquerAbsent(type: string, note: string) {
    if (!worksite || !chef || !absenceModal) return
    const op = absenceModal.op
    setAbsenceSaving(true)
    const { error } = await supabase.from('absences').insert({
      user_id: op.id, worksite_id: worksite.id, date: dateSel,
      type, note: note.trim() || null, recorded_by: chef.id,
    })
    setAbsenceSaving(false)
    if (error) { setErreur('Impossible d\'enregistrer l\'absence : ' + error.message); return }
    setAbsenceModal(null)
    await refresh()
  }

  async function annulerAbsence(uid: string) {
    const a = getAbsence(uid)
    if (!a) return
    await supabase.from('absences').delete().eq('id', a.id)
    setAbsences(prev => prev.filter(x => x.id !== a.id))
  }

  /* ── Formulaire départ inline ── */
  function ouvrirDepart(entryId: string) {
    setDepartEntryId(entryId)
    setDepartOut(isToday ? nowHHMM() : '')
    setDepartPause('0')
  }

  async function confirmerDepart(entryId: string, clockIn: string) {
    if (!departOut) { setErreur('Heure de départ requise.'); return }
    const [iH, iM] = clockIn.split(':').map(Number)
    const [oH, oM] = departOut.split(':').map(Number)
    if (oH * 60 + oM <= iH * 60 + iM) {
      setErreur("L'heure de départ doit être après l'heure d'arrivée.")
      return
    }
    const dureeMin = oH * 60 + oM - iH * 60 - iM - (parseInt(departPause) || 0)
    if (dureeMin > 600) {
      const h = Math.floor(dureeMin / 60)
      const m = dureeMin % 60
      setDepartAlerte({ entryId, clockIn, duree: `${h}h${m.toString().padStart(2, '0')}` })
      return
    }
    await executerDepart(entryId)
  }

  async function executerDepart(entryId: string) {
    setDepartSaving(true)
    setErreur('')
    const { data, error } = await supabase
      .from('timeentries')
      .update({ clock_out: departOut + ':00', pause_min: parseInt(departPause) || 0 })
      .eq('id', entryId)
      .select()
    setDepartSaving(false)
    if (error)                      { setErreur('Départ impossible : ' + error.message); return }
    if (!data || data.length === 0) { setErreur('Départ impossible : aucune ligne mise à jour'); return }
    setDepartEntryId(null)
    setDepartAlerte(null)
    await refresh()
  }

  /* ── Saisie manuelle / correction ── */
  async function saveEntry(d: { ci: string; co: string | null; pause: number; reason: string }) {
    if (!worksite || !modal) return
    setModalSaving(true)
    setErreur('')

    if (modal.kind === 'manuel') {
      const opWsId  = wsOfOp(modal.op)
      const opActif = activeOpForWs(opWsId)
      const { error } = await supabase.from('timeentries').insert({
        user_id:           modal.op.id,
        worksite_id:       opWsId || worksite?.id,
        operation_id:      opActif?.id ?? opEnCours?.id ?? null,
        date:              dateSel,
        clock_in:          d.ci,
        clock_out:         d.co,
        pause_min:         d.pause,
        source:            'manuelle',
        correction_reason: d.reason,
      })
      if (error) setErreur('Saisie impossible : ' + error.message)
    } else if (modal.kind === 'corriger') {
      const { error } = await supabase
        .from('timeentries')
        .update({
          clock_in:          d.ci,
          clock_out:         d.co,
          pause_min:         d.pause,
          corrected_by:      chef?.id ?? null,
          corrected_at:      new Date().toISOString(),
          correction_reason: d.reason,
        })
        .eq('id', modal.entry.id)
      if (error) setErreur('Correction impossible : ' + error.message)
    }

    setModalSaving(false)
    setModal(null)
    await refresh()
  }

  /* ── Valider la feuille ── */
  function validerFeuille() {
    if (!chef) return
    const sansDepart = entries.filter(e => !e.clock_out)
    if (sansDepart.length > 0) {
      setErreur(`${sansDepart.length} opérateur(s) sont encore pointés (départ non enregistré). Enregistre leur départ avant de valider.`)
      return
    }
    setConfirmFeuille(true)
  }

  async function executerValiderFeuille() {
    if (!chef) return
    setConfirmFeuille(false)
    const ids = entries.filter(e => !e.validated_at).map(e => e.id)
    if (ids.length === 0) return
    const { error } = await supabase
      .from('timeentries')
      .update({ validated_by: chef.id, validated_at: new Date().toISOString() })
      .in('id', ids)
    if (error) { setErreur('Validation impossible : ' + error.message); return }
    await refresh()
  }

  const total = entries.reduce((s, e) => s + (calcHeures(e) ?? 0), 0)

  /* ── Carte opérateur ── */
  function renderOpCard(op: User) {
    const userEntries = getEntriesForUser(op.id)
    const activeEntry = getActiveEntry(op.id)
    const hasEntries  = userEntries.length > 0
    const allDone     = hasEntries && userEntries.every(e => !!e.clock_out)
    const absence     = getAbsence(op.id)
    const userTotal   = userEntries.reduce((s, e) => s + (calcHeures(e) ?? 0), 0)
    const showDepart  = activeEntry !== null && departEntryId === activeEntry.id
    const opWsId      = wsOfOp(op)
    const opWsName    = allWorksites.find(w => w.id === opWsId)?.name ?? null
    const opActif     = activeOpForWs(opWsId)
    const wsEnDefaut  = opWsId === worksite?.id

    const avatarBg =
      absence   ? '#fee2e2' :
      activeEntry ? 'var(--color-ydem-light)' :
      allDone   ? '#dcfce7' :
      '#f1f5f9'

    const avatarColor =
      absence   ? '#dc2626' :
      activeEntry ? 'var(--color-ydem-dark)' :
      allDone   ? '#16a34a' :
      '#6b7f8f'

    return (
      <div className="card" style={{ padding: '1rem' }}>
        {/* ── Nom + badges ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
          <div style={{ width: '2.4rem', height: '2.4rem', borderRadius: '50%', flexShrink: 0, background: avatarBg, color: avatarColor, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.78rem', fontWeight: 700 }}>
            {op.initials}
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{op.name}</p>
            <div style={{ display: 'flex', gap: '0.3rem', marginTop: '0.1rem', flexWrap: 'wrap' }}>
              {absence && (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#fee2e2', color: '#dc2626', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>
                  Absent · {ABSENCE_LABELS[absence.type]}
                </span>
              )}
              {!absence && activeEntry && (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>
                  En cours
                </span>
              )}
              {!absence && allDone && (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#dcfce7', color: '#16a34a', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>
                  Terminé · {userEntries.length > 1 ? `${userEntries.length} créneaux` : '1 créneau'}
                </span>
              )}
              {userEntries.some(e => e.source === 'manuelle' && !e.corrected_at) && (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#ffedd5', color: 'var(--color-alerte-orange)', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>Manuel</span>
              )}
              {userEntries.some(e => !!e.corrected_at) && (
                <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#f3e8ff', color: '#6b21a8', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>Corrigé</span>
              )}
            </div>
          </div>
        </div>

        {/* ── Chantier assigné ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem', padding: '0.5rem 0.75rem', background: opActif ? 'var(--color-fond)' : '#fff7ed', borderRadius: '0.55rem', border: `1px solid ${opActif ? 'var(--color-bordure)' : '#fed7aa'}` }}>
          <MapPin size={14} color={opActif ? 'var(--color-ydem-dark)' : '#d97706'} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {opWsName ?? (wsEnDefaut ? worksite?.name : '—')}
              {wsEnDefaut && <span style={{ marginLeft: '0.35rem', fontSize: '0.65rem', color: 'var(--color-texte-doux)', fontWeight: 400 }}>(défaut)</span>}
            </p>
            {opActif ? (
              <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-ydem-dark)', fontWeight: 600 }}>
                ▶ {opActif.custom_label ?? OPERATION_LABELS[opActif.type as OperationType] ?? opActif.type} en cours
              </p>
            ) : (
              <p style={{ margin: 0, fontSize: '0.7rem', color: '#d97706', fontWeight: 600 }}>
                Pas d'opération ouverte
              </p>
            )}
          </div>
          {allWorksites.length > 1 && (
            <button onClick={() => setAffectModal({ op })}
              style={{ background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '0.4rem', cursor: 'pointer', padding: '0.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', color: 'var(--color-texte-doux)', fontWeight: 600, flexShrink: 0 }}>
              <ChevronsUpDown size={13} /> Changer
            </button>
          )}
        </div>

        {/* ── Absence ── */}
        {absence && (
          <div style={{ background: '#fee2e2', border: '1.5px solid #fca5a5', borderRadius: '0.65rem', padding: '0.65rem 0.85rem', marginBottom: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#7f1d1d' }}>
                  {ABSENCE_LABELS[absence.type]}
                </p>
                {absence.note && (
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: '#991b1b' }}>{absence.note}</p>
                )}
              </div>
              {!feuilleOk && isToday && (
                <button
                  onClick={() => annulerAbsence(op.id)}
                  style={{ background: 'none', border: '1px solid #fca5a5', borderRadius: '0.45rem', cursor: 'pointer', padding: '0.3rem 0.6rem', fontSize: '0.75rem', color: '#dc2626', fontWeight: 600 }}>
                  Annuler
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Créneaux ── */}
        {hasEntries && !absence && (
          <div style={{ marginBottom: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {userEntries.map((e, idx) => {
              const h = calcHeures(e)
              return (
                <div key={e.id} style={{ background: 'var(--color-fond)', borderRadius: '0.55rem', overflow: 'hidden' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto auto', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.65rem' }}>
                    {/* Label créneau */}
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-texte-doux)', minWidth: '3.5rem' }}>
                      {userEntries.length > 1 ? `Créneau ${idx + 1}` : 'Horaires'}
                    </span>
                    {/* Horaires */}
                    <span style={{ fontSize: '0.85rem', color: 'var(--color-texte)', fontWeight: 600 }}>
                      {fmt(e.clock_in)}
                      {' → '}
                      {e.clock_out ? fmt(e.clock_out) : <span style={{ color: 'var(--color-ydem)', fontWeight: 700 }}>en cours</span>}
                      {(e.pause_min ?? 0) > 0 && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--color-texte-doux)', marginLeft: '0.35rem' }}>
                          (pause {e.pause_min}m)
                        </span>
                      )}
                    </span>
                    {/* Total */}
                    <span style={{ fontWeight: 700, fontSize: '0.88rem', color: h !== null ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)' }}>
                      {h !== null ? fmtH(h) : '—'}
                    </span>
                    {/* Corriger ce créneau */}
                    {!feuilleOk && e.clock_out && (
                      <button
                        onClick={() => { setDepartEntryId(null); setModal({ kind: 'corriger', op, entry: e }) }}
                        style={{ background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '0.35rem', cursor: 'pointer', padding: '0.2rem 0.4rem', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center' }}>
                        <Edit2 size={12} />
                      </button>
                    )}
                  </div>
                  {/* Traçabilité */}
                  {(e.corrected_at || e.source === 'manuelle') && (
                    <div style={{ padding: '0.2rem 0.65rem 0.35rem', borderTop: '1px solid rgba(0,0,0,0.06)', background: e.corrected_at ? '#faf5ff' : '#fff7ed' }}>
                      <p style={{ margin: 0, fontSize: '0.68rem', color: e.corrected_at ? '#6b21a8' : '#c2410c', fontWeight: 600 }}>
                        {e.corrected_at
                          ? `Corrigé — ${formatDateHeure(e.corrected_at)}`
                          : 'Saisie manuelle'
                        }
                        {e.correction_reason ? ` · ${e.correction_reason}` : ''}
                      </p>
                    </div>
                  )}
                </div>
              )
            })}

            {/* Total multi-créneaux */}
            {userEntries.length > 1 && userTotal > 0 && (
              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.2rem' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                  Total : {fmtH(userTotal)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* ── Actions ── */}
        {!feuilleOk && !absence && (
          !hasEntries ? (
            /* Pas encore pointé */
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {isToday && checklistFaite !== false && opActif && (
                <button className="btn btn-primary btn-lg" style={{ flex: 3, minWidth: '10rem' }}
                  onClick={() => arrivee(op)} disabled={savingArr === op.id}>
                  {savingArr === op.id
                    ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                    : <><LogIn size={18} /> Pointer l'arrivée</>
                  }
                </button>
              )}
              {isToday && checklistFaite === false && (
                <div style={{ flex: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', background: '#fff7ed', borderRadius: '0.65rem', padding: '0.75rem', border: '1.5px solid #fb923c', minHeight: '3.5rem' }}>
                  <ClipboardList size={15} color="#c2410c" />
                  <span style={{ fontSize: '0.78rem', color: '#9a3412', fontWeight: 600 }}>Checklist du matin requise</span>
                </div>
              )}
              {isToday && checklistFaite !== false && !opActif && (
                <div style={{ flex: 3, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', background: '#f1f5f9', borderRadius: '0.65rem', padding: '0.75rem', border: '1.5px solid var(--color-bordure)', minHeight: '3.5rem' }}>
                  <AlertCircle size={15} color="#94a3b8" />
                  <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Ouvrir une opération d'abord</span>
                </div>
              )}
              {isToday && (
                <button
                  onClick={() => setAbsenceModal({ op })}
                  style={{ flex: 1, minWidth: '3rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.3rem', background: 'var(--color-fond)', border: '1.5px solid #fca5a5', borderRadius: '0.65rem', cursor: 'pointer', padding: '0.65rem 0.5rem', minHeight: '3.5rem', fontSize: '0.78rem', color: '#dc2626', fontWeight: 600 }}
                  title="Marquer absent">
                  <UserX size={16} />
                  {!opActif && <span>Absent</span>}
                </button>
              )}
              <button className="btn btn-secondary" style={{ flex: isToday ? 'none' : undefined, minHeight: '3.5rem', minWidth: '3rem', width: isToday ? undefined : '100%' }}
                onClick={() => setModal({ kind: 'manuel', op })} title="Saisie manuelle">
                <Plus size={17} />
                {!isToday && <span style={{ marginLeft: '0.4rem', fontSize: '0.85rem' }}>Saisie manuelle</span>}
              </button>
            </div>

          ) : activeEntry && !showDepart ? (
            /* Arrivée pointée, en attente du départ */
            <button className="btn btn-lg btn-full" style={{ background: '#16a34a', color: '#fff' }}
              onClick={() => ouvrirDepart(activeEntry.id)}>
              <LogOutIcon size={18} /> Pointer le départ
            </button>

          ) : activeEntry && showDepart ? (
            /* Formulaire départ inline */
            <div style={{ background: 'var(--color-ydem-light)', borderRadius: '0.75rem', padding: '0.85rem', marginTop: '0.25rem' }}>
              <p style={{ margin: '0 0 0.65rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                Confirmer le départ
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.65rem' }}>
                <div>
                  <p style={{ margin: '0 0 0.25rem', fontSize: '0.75rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>HEURE DE DÉPART</p>
                  <input type="time" value={departOut} onChange={ev => setDepartOut(ev.target.value)} style={{ ...inp, width: '100%' }} />
                </div>
                <div>
                  <p style={{ margin: '0 0 0.25rem', fontSize: '0.75rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>PAUSE (min)</p>
                  <input type="number" min="0" step="15" value={departPause} onChange={ev => setDepartPause(ev.target.value)} style={{ ...inp, width: '100%' }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" style={{ flex: 1, minHeight: '3rem' }}
                  onClick={() => setDepartEntryId(null)} disabled={departSaving}>
                  Annuler
                </button>
                <button className="btn btn-lg" style={{ flex: 2, background: '#16a34a', color: '#fff' }}
                  onClick={() => confirmerDepart(activeEntry.id, activeEntry.clock_in)} disabled={departSaving}>
                  {departSaving
                    ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                    : 'Enregistrer le départ'
                  }
                </button>
              </div>
            </div>

          ) : allDone ? (
            /* Tous les créneaux terminés — option ajouter un créneau */
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#16a34a', fontSize: '0.88rem', fontWeight: 600, paddingTop: '0.1rem' }}>
                <CheckCircle size={17} /> Journée enregistrée
              </div>
              {isToday && opActif && (
                <button
                  onClick={() => arrivee(op)} disabled={savingArr === op.id}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--color-fond)', border: '1.5px solid var(--color-ydem)', borderRadius: '0.55rem', cursor: 'pointer', padding: '0.55rem 0.85rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                  {savingArr === op.id
                    ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                    : <><PlusCircle size={15} /> Ajouter un créneau</>}
                </button>
              )}
            </div>
          ) : null
        )}
      </div>
    )
  }

  const inp: React.CSSProperties = {
    padding: '0.55rem 0.65rem', fontSize: '1rem',
    border: '1.5px solid var(--color-ydem)', borderRadius: '0.5rem',
    background: '#fff', color: 'var(--color-texte)', outline: 'none', boxSizing: 'border-box',
  }

  if (wsLoading || initLoad) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
    </div>
  )

  if (!worksite) return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
      <p>Aucun chantier actif.</p>
    </div>
  )

  return (
    <div>
      {/* ── Onglets ── */}
      <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '1rem' }}>
        {([
          { id: 'feuille', label: 'Feuille',      icon: <CalendarDays size={14} /> },
          { id: 'mois',    label: 'Par mois',     icon: <Calendar size={14} /> },
          { id: 'recap',   label: 'Heures / op.', icon: <BarChart2 size={14} /> },
        ] as const).map(tab => (
          <button
            key={tab.id}
            onClick={() => setOnglet(tab.id)}
            style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem',
              padding: '0.65rem', borderRadius: '0.65rem', border: 'none', cursor: 'pointer',
              fontWeight: 700, fontSize: '0.85rem',
              background: onglet === tab.id ? 'var(--color-ydem)'      : 'var(--color-surface)',
              color:      onglet === tab.id ? '#fff'                   : 'var(--color-texte-doux)',
              boxShadow:  onglet === tab.id ? '0 2px 8px rgba(63,160,214,0.3)' : 'none',
              transition: 'all 0.15s',
            }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* ────────── VUE FEUILLE ────────── */}
      {onglet === 'feuille' && (
        <>
          {/* Navigation date */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', background: 'var(--color-ydem-light)', borderRadius: '0.75rem', padding: '0.65rem 0.85rem' }}>
            <button
              onClick={() => setDateSel(prevDate(dateSel))}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-ydem-dark)', display: 'flex' }}>
              <ChevronLeft size={22} />
            </button>
            <div style={{ flex: 1, textAlign: 'center' }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', textTransform: 'capitalize', color: 'var(--color-ydem-dark)' }}>
                {labelDate(dateSel)}
              </p>
              {!isToday && (
                <button onClick={() => setDateSel(todayStr())}
                  style={{ background: 'rgba(255,255,255,0.6)', border: 'none', borderRadius: '0.4rem', padding: '0.15rem 0.6rem', marginTop: '0.15rem', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                  Aujourd'hui
                </button>
              )}
            </div>
            <button
              onClick={() => { if (!isToday) setDateSel(nextDate(dateSel)) }}
              disabled={isToday}
              style={{ background: 'none', border: 'none', cursor: isToday ? 'default' : 'pointer', padding: '0.25rem', color: isToday ? 'var(--color-bordure)' : 'var(--color-ydem-dark)', display: 'flex' }}>
              <ChevronRight size={22} />
            </button>
          </div>

          {/* Checklist non faite */}
          {isToday && checklistFaite === false && (
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', background: '#fff7ed', border: '2px solid #fb923c', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '0.65rem' }}>
              <ClipboardList size={18} color="#c2410c" style={{ flexShrink: 0, marginTop: '0.05rem' }} />
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#9a3412' }}>Checklist du matin non faite</p>
                <p style={{ margin: '0.2rem 0 0.5rem', fontSize: '0.78rem', color: '#9a3412' }}>
                  Le pointage est bloqué tant que la checklist n'est pas validée.
                </p>
                <button
                  onClick={() => setShowChecklist(true)}
                  style={{ background: '#c2410c', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.45rem 0.85rem', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ClipboardList size={15} /> Faire la checklist maintenant
                </button>
              </div>
            </div>
          )}

          {/* Opération active */}
          {isToday && checklistFaite !== false && !opEnCours && (
            <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'flex-start', background: '#fee2e2', border: '2px solid #fca5a5', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '1rem' }}>
              <AlertCircle size={18} color="#dc2626" style={{ flexShrink: 0, marginTop: '0.05rem' }} />
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: '#7f1d1d' }}>
                  Pointage bloqué — aucune opération ouverte
                </p>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#991b1b' }}>
                  Ouvrez d'abord une opération depuis l'onglet <strong>Le chantier</strong>.
                </p>
              </div>
            </div>
          )}
          {isToday && checklistFaite !== false && opEnCours && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--color-ydem-light)', borderRadius: '0.65rem', padding: '0.55rem 0.85rem', marginBottom: '1rem', border: '1px solid var(--color-ydem)' }}>
              <Loader size={14} color="var(--color-ydem)" style={{ animation: 'spin 2s linear infinite', flexShrink: 0 }} />
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-ydem-dark)', fontWeight: 700 }}>
                {opEnCours.custom_label ?? OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type} — en cours
              </p>
            </div>
          )}

          {/* Erreur */}
          {erreur && (
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '1rem' }}>
              <AlertCircle size={18} color="#dc2626" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#7f1d1d' }}>{erreur}</p>
            </div>
          )}

          {/* Feuille validée */}
          {feuilleOk && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#dcfce7', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
              <CheckCircle size={18} color="#16a34a" />
              <span style={{ fontSize: '0.85rem', color: '#14532d', fontWeight: 600 }}>Feuille validée</span>
            </div>
          )}

          {/* Pointer toute l'équipe */}
          {isToday && checklistFaite !== false && operateurs.some(op => getEntriesForUser(op.id).length === 0 && !getAbsence(op.id) && activeOpForWs(wsOfOp(op))) && (
            <>
              {!confirmTousPresents ? (
                <button
                  onClick={() => setConfirmTousPresents(true)}
                  disabled={savingAll}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.75rem', padding: '0.9rem 1rem', background: '#166534', color: '#fff', border: 'none', borderRadius: '0.75rem', fontWeight: 700, fontSize: '0.95rem', cursor: 'pointer', minHeight: '3rem', boxShadow: '0 2px 8px rgba(22,101,52,0.25)' }}
                >
                  {savingAll
                    ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                    : <><Users size={18} /> Pointer toute l'équipe</>
                  }
                </button>
              ) : (
                <div style={{ background: '#f0fdf4', border: '2px solid #16a34a', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '0.75rem' }}>
                  <p style={{ margin: '0 0 0.5rem', fontWeight: 700, fontSize: '0.9rem', color: '#14532d' }}>
                    Confirmer la présence de {operateurs.filter(op => getEntriesForUser(op.id).length === 0 && !getAbsence(op.id) && activeOpForWs(wsOfOp(op))).length} personne(s) à {nowHHMM()} ?
                  </p>
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#166534' }}>
                    {operateurs.filter(op => getEntriesForUser(op.id).length === 0 && !getAbsence(op.id) && activeOpForWs(wsOfOp(op))).map(op => op.name).join(', ')}
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button onClick={() => setConfirmTousPresents(false)}
                      style={{ flex: 1, padding: '0.65rem', borderRadius: '0.55rem', border: '1.5px solid var(--color-bordure)', background: '#fff', cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem' }}>
                      Annuler
                    </button>
                    <button onClick={executerTousPresents} disabled={savingAll}
                      style={{ flex: 2, padding: '0.65rem', borderRadius: '0.55rem', border: 'none', background: '#166534', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                      {savingAll ? <Loader size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <><Users size={15} /> Confirmer</>}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Cartes opérateurs */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.25rem' }}>
            {(() => {
              const presents = operateurs.filter(op => getEntriesForUser(op.id).length > 0 || !!getAbsence(op.id))
              const absents  = operateurs.filter(op => getEntriesForUser(op.id).length === 0 && !getAbsence(op.id))
              const groupes  = [...presents, ...absents]
              const separateur = presents.length > 0 && absents.length > 0
              return groupes.map((op, idx) => {
                const showSep = separateur && idx === presents.length
                return (
                  <div key={op.id}>
                    {showSep && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.25rem 0 0.25rem' }}>
                        <div style={{ flex: 1, height: '1px', background: 'var(--color-bordure)' }} />
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Non pointés</span>
                        <div style={{ flex: 1, height: '1px', background: 'var(--color-bordure)' }} />
                      </div>
                    )}
                    {renderOpCard(op)}
                  </div>
                )
              })
            })()}
            {operateurs.length === 0 && (
              <div className="card" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-texte-doux)' }}>
                <p style={{ margin: 0 }}>Aucun membre d'équipe trouvé.</p>
              </div>
            )}
          </div>

          {/* Total du jour */}
          {entries.length > 0 && (
            <div className="card" style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.88rem', color: 'var(--color-texte-doux)' }}>Total équipe — {isToday ? "aujourd'hui" : labelDate(dateSel).split(' ').slice(0, 2).join(' ')}</span>
              <span style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--color-ydem-dark)' }}>{fmtH(total)}</span>
            </div>
          )}

          {entries.length === 0 && !isToday && !initLoad && (
            <div className="card" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-texte-doux)', marginBottom: '1rem' }}>
              <p style={{ margin: 0 }}>Aucun pointage ce jour.</p>
            </div>
          )}

          {/* Valider la feuille */}
          {entries.length > 0 && !feuilleOk && (
            <div style={{ position: 'sticky', bottom: 0, paddingBottom: '0.75rem', paddingTop: '0.25rem', background: 'var(--color-surface)', borderTop: '1px solid var(--color-bordure)' }}>
              {!confirmFeuille ? (
                <button className="btn btn-primary btn-lg btn-full" onClick={validerFeuille}>
                  <CheckCircle size={20} /> Valider la feuille du {isToday ? 'jour' : labelDate(dateSel).split(' ').slice(0, 2).join(' ')}
                </button>
              ) : (
                <div style={{ background: '#eff6ff', border: '2px solid #3b82f6', borderRadius: '0.75rem', padding: '0.85rem 1rem' }}>
                  <p style={{ margin: '0 0 0.35rem', fontWeight: 700, fontSize: '0.9rem', color: '#1e40af' }}>
                    Confirmer la validation ?
                  </p>
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#1e40af' }}>
                    Tu valides {entries.filter(e => !e.validated_at).length} créneau(x) pour {isToday ? "aujourd'hui" : labelDate(dateSel).split(' ').slice(0, 2).join(' ')}. Action définitive.
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button onClick={() => setConfirmFeuille(false)}
                      style={{ flex: 1, padding: '0.65rem', borderRadius: '0.55rem', border: '1.5px solid var(--color-bordure)', background: '#fff', cursor: 'pointer', fontWeight: 600, fontSize: '0.88rem' }}>
                      Annuler
                    </button>
                    <button onClick={executerValiderFeuille}
                      style={{ flex: 2, padding: '0.65rem', borderRadius: '0.55rem', border: 'none', background: 'var(--color-ydem)', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                      <CheckCircle size={15} /> Confirmer la validation
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ────────── VUE PAR MOIS ────────── */}
      {onglet === 'mois' && (
        <VueMensuelle worksiteId={worksite.id} operateurs={operateurs} />
      )}

      {/* ────────── VUE RÉCAP ────────── */}
      {onglet === 'recap' && (
        <>
          <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>
            Heures cumulées par opération — {worksite.name}
          </p>
          <RecapSection worksiteId={worksite.id} operations={operations} />
        </>
      )}

      {/* Modale checklist du matin */}
      {showChecklist && worksite && (
        <ChecklistDebutModal
          worksiteId={worksite.id}
          onClose={() => setShowChecklist(false)}
          onDone={async () => { setShowChecklist(false); await refresh() }}
        />
      )}

      {/* Modale affectation */}
      {affectModal && (
        <AffecterModal
          op={affectModal.op}
          worksites={allWorksites}
          activeOps={activeOps}
          onSave={affecter}
          onCancel={() => setAffectModal(null)}
          saving={affectSaving}
        />
      )}

      {/* Modale absence */}
      {absenceModal && (
        <AbsenceModal
          op={absenceModal.op}
          onSave={marquerAbsent}
          onCancel={() => setAbsenceModal(null)}
          saving={absenceSaving}
        />
      )}

      {/* Modale saisie / correction */}
      {modal && (
        <EntryModal
          op={modal.op}
          entry={modal.kind === 'corriger' ? modal.entry : null}
          onSave={saveEntry}
          onCancel={() => setModal(null)}
          saving={modalSaving}
        />
      )}

      {/* Modal alerte heures excessives (> 10h) */}
      {departAlerte && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: '400px', borderRadius: '1rem', overflow: 'hidden', border: '2px solid #f59e0b' }}>
            <div style={{ background: '#fff7ed', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <AlertTriangle size={22} color="#d97706" />
              <span style={{ fontWeight: 700, fontSize: '1rem', color: '#92400e' }}>Durée inhabituellement longue</span>
            </div>
            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-texte)' }}>
                Tu es sur le point d'enregistrer <strong>{departAlerte.duree}</strong> de travail. C'est une durée exceptionnelle.
              </p>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
                Vérifie que l'heure d'arrivée et de départ sont correctes avant de confirmer.
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={() => setDepartAlerte(null)}
                  style={{ flex: 1, padding: '0.75rem', borderRadius: '0.6rem', border: '1.5px solid var(--color-bordure)', background: '#fff', cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' }}>
                  Corriger
                </button>
                <button onClick={() => executerDepart(departAlerte.entryId)}
                  style={{ flex: 1, padding: '0.75rem', borderRadius: '0.6rem', border: 'none', background: '#d97706', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem' }}>
                  Confirmer {departAlerte.duree}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
