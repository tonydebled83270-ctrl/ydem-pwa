import { useState, useEffect, useCallback } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type OperationType } from '@/types'
import type { User, TimeEntry } from '@/types'
import { LogIn, Plus, CheckCircle, Loader, Edit2, AlertCircle } from 'lucide-react'

/* ─── Utilitaires ─────────────────────────────────────────── */

function calcHeures(e: TimeEntry): number | null {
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

/* ─── Page principale ────────────────────────────────────── */

type Modal =
  | { kind: 'manuel';   op: User }
  | { kind: 'corriger'; op: User; entry: TimeEntry }

export default function EquipePage() {
  const { worksite, operations, loading: wsLoading } = useWorksite()
  const { user: chef } = useAuth()

  const today = todayStr()
  const [operateurs, setOperateurs] = useState<User[]>([])
  const [entries,    setEntries]    = useState<TimeEntry[]>([])
  const [initLoad,   setInitLoad]   = useState(true)
  const [erreur,     setErreur]     = useState('')
  const [feuilleOk,  setFeuilleOk]  = useState(false)
  const [modal,      setModal]      = useState<Modal | null>(null)
  const [modalSaving, setModalSaving] = useState(false)

  /* Formulaire départ inline — plus de modale */
  const [departOpId,    setDepartOpId]    = useState<string | null>(null)
  const [departOut,     setDepartOut]     = useState('')
  const [departPause,   setDepartPause]   = useState('0')
  const [departSaving,  setDepartSaving]  = useState(false)
  const [savingArrivee, setSavingArrivee] = useState<string | null>(null)

  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null

  const refresh = useCallback(async (showSpinner = false) => {
    if (!worksite) return
    if (showSpinner) setInitLoad(true)
    setErreur('')

    const [{ data: users }, { data: te, error: teErr }] = await Promise.all([
      supabase.from('users').select('*').in('role', ['operator', 'chef']).order('name'),
      supabase.from('timeentries').select('*').eq('worksite_id', worksite.id).eq('date', today),
    ])

    if (teErr) setErreur('Impossible de charger les pointages : ' + teErr.message)

    const list = (te ?? []) as TimeEntry[]
    setOperateurs((users ?? []) as User[])
    setEntries(list)
    setFeuilleOk(list.length > 0 && list.every(e => !!e.validated_at))
    setInitLoad(false)
  }, [worksite, today])

  useEffect(() => { refresh(true) }, [refresh])

  function getEntry(uid: string) {
    return entries.find(e => e.user_id === uid)
  }

  /* ── Pointer arrivée ── */
  async function arrivee(op: User) {
    if (!worksite) return
    setSavingArrivee(op.id)
    setErreur('')
    const { error } = await supabase.from('timeentries').insert({
      user_id:      op.id,
      worksite_id:  worksite.id,
      operation_id: opEnCours?.id ?? null,
      date:         today,
      clock_in:     nowHHMM() + ':00',
      source:       'tablette',
    })
    setSavingArrivee(null)
    if (error) { setErreur('Arrivée impossible : ' + error.message); return }
    await refresh()
  }

  /* ── Ouvrir formulaire départ inline ── */
  function ouvrirDepart(opId: string) {
    setDepartOpId(opId)
    setDepartOut(nowHHMM())
    setDepartPause('0')
  }

  /* ── Confirmer le départ (UPDATE par ID) ── */
  async function confirmerDepart(entryId: string) {
    if (!departOut) { setErreur('Heure de départ requise.'); return }
    setDepartSaving(true)
    setErreur('')

    const clockOut = departOut + ':00'
    const pauseMin = parseInt(departPause) || 0

    const { data, error } = await supabase
      .from('timeentries')
      .update({ clock_out: clockOut, pause_min: pauseMin })
      .eq('id', entryId)
      .select()

    setDepartSaving(false)

    if (error) {
      setErreur('Départ impossible : ' + error.message)
      return
    }
    if (!data || data.length === 0) {
      setErreur(`Départ impossible : aucune ligne mise à jour (id=${entryId})`)
      return
    }

    setDepartOpId(null)
    await refresh()
  }

  /* ── Saisie manuelle / correction ── */
  async function saveEntry(d: { ci: string; co: string | null; pause: number; reason: string }) {
    if (!worksite || !modal) return
    setModalSaving(true)
    setErreur('')

    if (modal.kind === 'manuel') {
      const { error } = await supabase.from('timeentries').insert({
        user_id:           modal.op.id,
        worksite_id:       worksite.id,
        operation_id:      opEnCours?.id ?? null,
        date:              today,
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
  async function validerFeuille() {
    if (!chef) return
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
  const dateLabel = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  const inp: React.CSSProperties = {
    padding: '0.55rem 0.65rem', fontSize: '1rem',
    border: '1.5px solid var(--color-ydem)', borderRadius: '0.5rem',
    background: '#fff', color: 'var(--color-texte)', outline: 'none', boxSizing: 'border-box',
  }

  if (wsLoading || initLoad) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
        <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    )
  }

  if (!worksite) {
    return <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}><p>Aucun chantier actif.</p></div>
  }

  return (
    <div>
      {/* En-tête */}
      <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{worksite.name}</p>
        <p style={{ margin: '0.15rem 0 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)', textTransform: 'capitalize' }}>{dateLabel}</p>
        <p style={{ margin: '0.35rem 0 0', fontSize: '0.82rem', color: 'var(--color-ydem-dark)', fontWeight: 600 }}>
          {opEnCours ? `Opération : ${OPERATION_LABELS[opEnCours.type as OperationType]}` : 'Aucune opération en cours'}
        </p>
      </div>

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
          <span style={{ fontSize: '0.85rem', color: '#14532d', fontWeight: 600 }}>Feuille du jour validée</span>
        </div>
      )}

      <h2 style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>Équipe</h2>

      {/* Cartes opérateurs */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1.25rem' }}>
        {operateurs.map(op => {
          const e       = getEntry(op.id)
          const enCours = !!e?.clock_in && !e?.clock_out
          const aFini   = !!e?.clock_in && !!e?.clock_out
          const heures  = e ? calcHeures(e) : null
          const showDepartForm = departOpId === op.id

          return (
            <div key={op.id} className="card" style={{ padding: '1rem' }}>
              {/* Nom + badges */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
                <div style={{
                  width: '2.4rem', height: '2.4rem', borderRadius: '50%', flexShrink: 0,
                  background: enCours ? 'var(--color-ydem-light)' : aFini ? '#dcfce7' : '#f1f5f9',
                  color: enCours ? 'var(--color-ydem-dark)' : aFini ? '#16a34a' : '#6b7f8f',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '0.78rem', fontWeight: 700,
                }}>
                  {op.initials}
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{op.name}</p>
                  <div style={{ display: 'flex', gap: '0.3rem', marginTop: '0.1rem', flexWrap: 'wrap' }}>
                    {enCours && <span style={{ fontSize: '0.68rem', fontWeight: 700, background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>En cours</span>}
                    {aFini   && <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#dcfce7', color: '#16a34a', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>Terminé</span>}
                    {e?.source === 'manuelle' && <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#ffedd5', color: 'var(--color-alerte-orange)', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>Manuel</span>}
                    {e?.corrected_at && <span style={{ fontSize: '0.68rem', fontWeight: 700, background: '#f3e8ff', color: '#6b21a8', borderRadius: '999px', padding: '0.05rem 0.45rem' }}>Corrigé</span>}
                  </div>
                </div>
                {e && !feuilleOk && (
                  <button onClick={() => { setDepartOpId(null); setModal({ kind: 'corriger', op, entry: e }) }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.35rem', color: 'var(--color-texte-doux)' }}>
                    <Edit2 size={17} />
                  </button>
                )}
              </div>

              {/* Horaires */}
              {e && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', marginBottom: '0.75rem', background: 'var(--color-fond)', borderRadius: '0.65rem', overflow: 'hidden', border: '1px solid var(--color-bordure)' }}>
                  {[
                    { label: 'ARRIVÉE', val: fmt(e.clock_in) },
                    { label: 'DÉPART',  val: fmt(e.clock_out), muted: !e.clock_out },
                    { label: 'TOTAL',   val: heures !== null ? fmtH(heures) : '—', muted: heures === null },
                  ].map(({ label, val, muted }, i) => (
                    <div key={label} style={{ padding: '0.6rem 0.75rem', borderRight: i < 2 ? '1px solid var(--color-bordure)' : 'none' }}>
                      <p style={{ margin: 0, fontSize: '0.68rem', color: 'var(--color-texte-doux)', fontWeight: 700 }}>{label}</p>
                      <p style={{ margin: '0.1rem 0 0', fontSize: '1.05rem', fontWeight: 700, color: muted ? 'var(--color-texte-doux)' : 'var(--color-texte)' }}>{val}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Pause */}
              {e && (e.pause_min ?? 0) > 0 && (
                <p style={{ margin: '0 0 0.6rem', fontSize: '0.78rem', color: 'var(--color-texte-doux)', textAlign: 'right' }}>
                  Pause : {e.pause_min} min
                </p>
              )}

              {/* ── Actions ── */}
              {!feuilleOk && (
                !e ? (
                  /* Pas encore arrivé */
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button className="btn btn-primary btn-lg" style={{ flex: 3 }}
                      onClick={() => arrivee(op)} disabled={savingArrivee === op.id}>
                      {savingArrivee === op.id
                        ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                        : <><LogIn size={18} /> Pointer l'arrivée</>
                      }
                    </button>
                    <button className="btn btn-secondary" style={{ flex: 1, minHeight: '3.5rem' }}
                      onClick={() => setModal({ kind: 'manuel', op })} title="Saisie manuelle">
                      <Plus size={17} />
                    </button>
                  </div>

                ) : enCours && !showDepartForm ? (
                  /* En cours — bouton pour ouvrir le formulaire départ */
                  <button
                    className="btn btn-lg btn-full"
                    style={{ background: '#16a34a', color: '#fff' }}
                    onClick={() => ouvrirDepart(op.id)}
                  >
                    Pointer le départ
                  </button>

                ) : enCours && showDepartForm ? (
                  /* Formulaire départ inline */
                  <div style={{ background: 'var(--color-ydem-light)', borderRadius: '0.75rem', padding: '0.85rem', marginTop: '0.25rem' }}>
                    <p style={{ margin: '0 0 0.65rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                      Confirmer le départ
                    </p>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.65rem' }}>
                      <div>
                        <p style={{ margin: '0 0 0.25rem', fontSize: '0.75rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>HEURE DE DÉPART</p>
                        <input
                          type="time"
                          value={departOut}
                          onChange={ev => setDepartOut(ev.target.value)}
                          style={{ ...inp, width: '100%' }}
                        />
                      </div>
                      <div>
                        <p style={{ margin: '0 0 0.25rem', fontSize: '0.75rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>PAUSE (min)</p>
                        <input
                          type="number" min="0" step="15"
                          value={departPause}
                          onChange={ev => setDepartPause(ev.target.value)}
                          style={{ ...inp, width: '100%' }}
                        />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button className="btn btn-secondary" style={{ flex: 1, minHeight: '3rem' }}
                        onClick={() => setDepartOpId(null)} disabled={departSaving}>
                        Annuler
                      </button>
                      <button
                        className="btn btn-lg"
                        style={{ flex: 2, background: '#16a34a', color: '#fff' }}
                        onClick={() => confirmerDepart(e!.id)}
                        disabled={departSaving}
                      >
                        {departSaving
                          ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                          : '✓ Enregistrer le départ'
                        }
                      </button>
                    </div>
                  </div>

                ) : aFini ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#16a34a', fontSize: '0.88rem', fontWeight: 600, paddingTop: '0.25rem' }}>
                    <CheckCircle size={17} /> Journée enregistrée
                  </div>
                ) : null
              )}
            </div>
          )
        })}

        {operateurs.length === 0 && (
          <div className="card" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-texte-doux)' }}>
            <p style={{ margin: 0 }}>Aucun membre d'équipe trouvé.</p>
          </div>
        )}
      </div>

      {/* Total */}
      {entries.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: '0.88rem', color: 'var(--color-texte-doux)' }}>Total équipe aujourd'hui</span>
          <span style={{ fontWeight: 700, fontSize: '1.2rem', color: 'var(--color-ydem-dark)' }}>{fmtH(total)}</span>
        </div>
      )}

      {/* Valider */}
      {entries.length > 0 && !feuilleOk && (
        <button className="btn btn-primary btn-lg btn-full" onClick={validerFeuille}>
          <CheckCircle size={20} /> Valider la feuille du jour
        </button>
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

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
