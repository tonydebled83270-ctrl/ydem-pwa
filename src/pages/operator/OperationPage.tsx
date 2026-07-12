import { useEffect, useState, useCallback, useRef } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, PHOTOS_OBLIGATOIRES, type OperationType } from '@/types'
import type { TimeEntry } from '@/types'
import { Loader, Clock, CheckCircle, Tablet, ChevronDown, ChevronUp, Camera, ChevronRight, ClipboardList, X, PhoneCall, RefreshCw } from 'lucide-react'
import ChecklistFinWidget from '@/components/ChecklistFinWidget'
import ActionAttendue from '@/components/ActionAttendue'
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
  const { worksite, operations, loading: wsLoading, error: wsError, refresh: wsRefresh } = useWorksite()
  const { user } = useAuth()

  const [entry,           setEntry]           = useState<TimeEntry | null | undefined>(undefined)
  const [loading,         setLoading]         = useState(true)
  const [showHeures,      setShowHeures]      = useState(false)
  const [showChecklist,   setShowChecklist]   = useState(true)
  const [checklistFaite,  setChecklistFaite]  = useState<boolean | null>(null)
  const [nbPhotosMq,      setNbPhotosMq]      = useState(0)

  const navigate  = useNavigate()
  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null
  const opForChecklist = opEnCours ?? (entry?.operation_id ? operations.find(o => o.id === entry.operation_id) ?? null : null)

  const prevOpIdRef = useRef<string | null | undefined>(undefined)
  const [nouvOp, setNouvOp] = useState<string | null>(null)

  /* Détecte quand l'opération change (chef vient de valider) */
  useEffect(() => {
    if (wsLoading) return
    const curId = opEnCours?.id ?? null
    if (prevOpIdRef.current === undefined) {
      prevOpIdRef.current = curId
      return
    }
    if (prevOpIdRef.current !== curId && curId !== null) {
      setNouvOp(opEnCours!.custom_label ?? OPERATION_LABELS[opEnCours!.type as OperationType] ?? opEnCours!.type)
    }
    prevOpIdRef.current = curId
  }, [opEnCours?.id, wsLoading])

  useEffect(() => {
    if (!nouvOp) return
    const t = setTimeout(() => setNouvOp(null), 6000)
    return () => clearTimeout(t)
  }, [nouvOp])

  const loadData = useCallback(async () => {
    if (!worksite || !user) return
    setLoading(true)
    const today = todayStr()
    const [{ data: te }, { data: cl }, { data: ph }] = await Promise.all([
      supabase.from('timeentries').select('clock_in,clock_out,pause_min').eq('worksite_id', worksite.id).eq('user_id', user.id).eq('date', today).maybeSingle(),
      supabase.from('checklist_instances').select('id').eq('worksite_id', worksite.id).eq('date', today).limit(1),
      opEnCours
        ? supabase.from('photos').select('type').eq('operation_id', opEnCours.id)
        : Promise.resolve({ data: [] as { type: string }[] }),
    ])
    setEntry(te as TimeEntry | null)
    setChecklistFaite((cl ?? []).length > 0)
    if (opEnCours) {
      const obligos = PHOTOS_OBLIGATOIRES[opEnCours.type as OperationType] ?? []
      const typesDone = new Set((ph ?? []).map(p => p.type))
      setNbPhotosMq(obligos.filter(o => !typesDone.has(o.type)).length)
    }
    setLoading(false)
  }, [worksite, user, opEnCours?.id])

  useEffect(() => { loadData() }, [loadData])

  /* Rafraîchissement automatique quand l'opérateur revient sur l'onglet */
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') {
        loadData()
        wsRefresh()  // recharge aussi la liste des opérations (opEnCours peut avoir changé)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [loadData, wsRefresh])

  const heures  = entry ? calcHeures(entry) : null
  const enCours = !!entry?.clock_in && !entry?.clock_out
  const aFini   = !!entry?.clock_in && !!entry?.clock_out

  /* Action prioritaire à afficher en haut */
  type ActionNow = { niveau: 'urgence' | 'action' | 'ok'; titre: string; detail?: string; btn?: string; dest?: string } | null
  const actionNow: ActionNow = (() => {
    if (!opEnCours) return null
    if (!entry?.clock_in)
      return { niveau: 'action', titre: "Tu n'es pas encore pointé", detail: 'Demande au chef de te pointer sur sa tablette.' }
    if (nbPhotosMq > 0)
      return { niveau: 'action', titre: `${nbPhotosMq} photo${nbPhotosMq > 1 ? 's' : ''} obligatoire${nbPhotosMq > 1 ? 's' : ''} à prendre`, detail: 'Le chef ne pourra pas valider l\'opération sans elles.', btn: 'Prendre →', dest: '/operateur/photos' }
    if (checklistFaite === false)
      return { niveau: 'action', titre: 'Checklist qualité à compléter', detail: 'Coche les points de fin d\'opération.', btn: 'Checklist →', dest: '/operateur/checklist' }
    if (enCours)
      return { niveau: 'ok', titre: 'Opération en cours — tout est OK', detail: 'Continue le travail. Pense aux photos en fin d\'étape.' }
    if (aFini)
      return { niveau: 'ok', titre: 'Journée terminée', detail: heures ? `${fmtH(heures)} pointées.` : undefined }
    return null
  })()

  if (wsLoading || loading) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', paddingTop: '4rem', gap: '0.85rem', color: 'var(--color-texte-doux)' }}>
      <Loader size={32} style={{ animation: 'spin 1s linear infinite' }} />
      <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 500 }}>Chargement de ton chantier…</p>
    </div>
  )

  if (wsError || !worksite) return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem 1.5rem' }}>
      <Tablet size={40} color="var(--color-texte-doux)" style={{ margin: '0 auto 1rem', display: 'block' }} />
      <p style={{ margin: '0 0 0.4rem', fontWeight: 700, fontSize: '1rem', color: 'var(--color-texte)' }}>
        Aucun chantier assigné
      </p>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)', lineHeight: 1.6 }}>
        Tu n'es pas encore affecté à un chantier actif.<br />
        Demande à ton chef de t'assigner depuis sa tablette :<br />
        <strong>Équipe & heures → sélectionner ton nom → chantier</strong>
      </p>
      <button
        onClick={() => wsRefresh()}
        style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0 auto', background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.6rem', padding: '0.65rem 1.25rem', fontWeight: 700, fontSize: '0.88rem', cursor: 'pointer' }}
      >
        <PhoneCall size={16} /> Actualiser
      </button>
    </div>
  )

  const prenomUser = user?.name?.split(' ')[0] ?? ''

  return (
    <div>
      {/* Bonjour + chantier */}
      {worksite && (
        <div style={{ marginBottom: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--color-bordure)' }}>
          <p style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--color-texte)' }}>
            Bonjour {prenomUser} 👋
          </p>
          <p style={{ margin: '0.1rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
            Tu es sur le chantier <strong>{worksite.name}</strong>
          </p>
        </div>
      )}

      {/* Statut de présence — visible immédiatement */}
      {enCours && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: '#dcfce7', border: '2px solid #16a34a', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '1rem' }}>
          <div style={{ width: '11px', height: '11px', borderRadius: '50%', background: '#16a34a', flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: '1rem', color: '#14532d' }}>
              En service depuis {formatTime(entry!.clock_in)}
            </p>
            {opEnCours && (
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.8rem', color: '#166534', fontWeight: 500 }}>
                {opEnCours.custom_label ?? OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type}
              </p>
            )}
          </div>
        </div>
      )}
      {aFini && heures !== null && nbPhotosMq > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: '#fff7ed', border: '2px solid #fb923c', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '1rem' }}>
          <Camera size={20} color="#ea580c" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#9a3412' }}>
              Journée pointée — {nbPhotosMq} action{nbPhotosMq > 1 ? 's' : ''} restante{nbPhotosMq > 1 ? 's' : ''}
            </p>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: '#c2410c' }}>
              {nbPhotosMq} photo{nbPhotosMq > 1 ? 's' : ''} obligatoire{nbPhotosMq > 1 ? 's' : ''} à prendre avant que le chef puisse valider
            </p>
          </div>
          <button onClick={() => navigate('/operateur/photos')} style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.4rem 0.75rem', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer', whiteSpace: 'nowrap' }}>
            Prendre →
          </button>
        </div>
      )}
      {aFini && heures !== null && nbPhotosMq === 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: '0.75rem', padding: '0.85rem 1rem', marginBottom: '1rem' }}>
          <CheckCircle size={20} color="#16a34a" style={{ flexShrink: 0 }} />
          <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', color: '#14532d' }}>
            Journée terminée — {fmtH(heures)} pointées
          </p>
        </div>
      )}

      {/* Banner : nouvelle opération démarrée par le chef */}
      {nouvOp && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#dcfce7', border: '1.5px solid #16a34a', borderRadius: '0.75rem', padding: '0.75rem 1rem', marginBottom: '1rem' }}>
          <CheckCircle size={20} color="#16a34a" style={{ flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#14532d' }}>Nouvelle opération démarrée</p>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.82rem', color: '#166534' }}>{nouvOp}</p>
          </div>
          <button onClick={() => setNouvOp(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem', lineHeight: 0, color: '#16a34a' }}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Action attendue maintenant */}
      {actionNow && (
        <ActionAttendue
          niveau={actionNow.niveau}
          titre={actionNow.titre}
          detail={actionNow.detail}
          btnLabel={actionNow.btn}
          onAction={actionNow.dest ? () => navigate(actionNow.dest!) : undefined}
        />
      )}

      {/* Étape de travail en cours */}
      {opEnCours ? (
        <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: '2px solid var(--color-ydem)' }}>
          <p style={{ margin: '0 0 0.2rem', fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-ydem-dark)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Étape de travail en cours
          </p>
          <p style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700 }}>
            {opEnCours.custom_label ?? OPERATION_LABELS[opEnCours.type as OperationType] ?? opEnCours.type}
          </p>
          {opEnCours.planned_hours != null && (
            <p style={{ margin: '0.3rem 0 0', fontSize: '0.88rem', color: 'var(--color-texte-doux)' }}>
              Objectif : {opEnCours.planned_hours}h
            </p>
          )}
          {/* Statut checklist du matin */}
          <div style={{ marginTop: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem 0.75rem', borderRadius: '0.45rem', background: checklistFaite ? '#dcfce7' : checklistFaite === false ? '#fff7ed' : 'transparent' }}>
            {checklistFaite === true && <><CheckCircle size={16} color="#16a34a" /><span style={{ fontSize: '0.85rem', color: '#166534', fontWeight: 600 }}>Vérifications du matin — OK</span></>}
            {checklistFaite === false && <><Clock size={16} color="#c2410c" /><span style={{ fontSize: '0.85rem', color: '#9a3412', fontWeight: 600 }}>Vérifications du matin — en attente du chef</span></>}
          </div>
        </div>
      ) : (
        <div className="card" style={{ marginBottom: '1rem', textAlign: 'center', padding: '2rem 1.25rem' }}>
          <Tablet size={40} color="var(--color-ydem)" style={{ margin: '0 auto 0.85rem', display: 'block' }} />
          <p style={{ margin: '0 0 0.5rem', fontWeight: 700, fontSize: '1.05rem', color: 'var(--color-texte)' }}>En attente du chef</p>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-texte-doux)', lineHeight: 1.6 }}>
            Le chef doit lancer ton étape de travail depuis la tablette.<br />
            Elle apparaîtra ici automatiquement.
          </p>
        </div>
      )}

      {/* ── Contrôle qualité (remonté ici pour accès immédiat) ── */}
      {opForChecklist && (
        <div className="card" style={{ marginBottom: '1rem', padding: 0, overflow: 'hidden' }}>
          <button
            onClick={() => setShowChecklist(v => !v)}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '0.9rem 1rem', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ClipboardList size={18} color="var(--color-ydem-dark)" />
              <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--color-texte)' }}>Points à vérifier</span>
            </div>
            {showChecklist
              ? <ChevronUp size={18} color="var(--color-texte-doux)" />
              : <ChevronDown size={18} color="var(--color-texte-doux)" />
            }
          </button>
          {showChecklist && (
            <div style={{ padding: '0 1rem 1rem' }}>
              <p style={{ margin: '0 0 0.75rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
                Coche les points au fur et à mesure. Le chef revérifiera à la validation.
              </p>
              <ChecklistFinWidget
                operationId={opForChecklist.id}
                operationType={opForChecklist.type}
                customChecklist={opForChecklist.step_checklist ?? undefined}
                isChef={false}
              />
            </div>
          )}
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
              Le chef ne peut pas valider l'opération sans {nbPhotosMq > 1 ? 'elles' : 'elle'}
            </p>
          </div>
          <ChevronRight size={16} color="#ea580c" style={{ flexShrink: 0 }} />
        </button>
      )}

      {/* Mes heures aujourd'hui */}
      <h2 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Mes heures aujourd'hui
      </h2>

      {entry ? (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', gap: '1.5rem', fontSize: '1rem', flexWrap: 'wrap', marginBottom: heures !== null ? '0.75rem' : 0 }}>
            <span><span style={{ color: 'var(--color-texte-doux)' }}>Arrivée </span><strong>{formatTime(entry.clock_in)}</strong></span>
            <span><span style={{ color: 'var(--color-texte-doux)' }}>Départ </span><strong>{formatTime(entry.clock_out)}</strong></span>
            {(entry.pause_min ?? 0) > 0 && (
              <span><span style={{ color: 'var(--color-texte-doux)' }}>Pause </span><strong>{entry.pause_min} min</strong></span>
            )}
          </div>
          {aFini && heures !== null && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#16a34a', fontWeight: 700, fontSize: '1rem' }}>
              <CheckCircle size={16} /> {fmtH(heures)} pointées aujourd'hui
            </div>
          )}
          {entry.source === 'manuelle' && (
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem', color: 'var(--color-alerte-orange)', fontWeight: 600 }}>
              ⚠ Horaires saisis par le chef (tablette non disponible)
            </p>
          )}
          {entry.corrected_at && (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: '#6b21a8', fontWeight: 600 }}>
              Horaires ajustés par le chef — si tu as un doute, parle-lui directement.
            </p>
          )}
        </div>
      ) : (
        <div className="card" style={{ marginBottom: '1.25rem', padding: '1.1rem 1.25rem', background: 'var(--color-fond)', border: '1.5px solid var(--color-bordure)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
            <Tablet size={24} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
            <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>Pas encore enregistré aujourd'hui</p>
          </div>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--color-texte-doux)', lineHeight: 1.6 }}>
            Demande à ton chef de t'enregistrer à l'arrivée sur la <strong>tablette du chantier</strong>.
          </p>
        </div>
      )}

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

      {/* Bouton actualiser discret */}
      <div style={{ textAlign: 'center', paddingTop: '0.5rem', paddingBottom: '0.75rem' }}>
        <button
          onClick={() => { loadData(); wsRefresh() }}
          style={{ background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '0.5rem', padding: '0.45rem 1rem', fontSize: '0.78rem', color: 'var(--color-texte-doux)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <RefreshCw size={12} /> Actualiser
        </button>
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
