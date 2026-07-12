import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { opLabel, BLOCAGE_LABELS, type Operation, type OperationStatus, type WorksiteType, type BlocageType } from '@/types'
import {
  CheckCircle, Circle, Loader, Play, CheckSquare, RotateCcw,
  AlertTriangle, ClipboardCheck, Users, Camera, Package,
  ChevronRight, ChevronDown, Clock, AlertCircle, FileText, Bell,
  LogIn, LogOut as LogOutIcon,
} from 'lucide-react'
import PinModal from '@/components/PinModal'
import ChecklistDebutModal from '@/components/ChecklistDebutModal'
import ActionAttendue from '@/components/ActionAttendue'

const STATUT_CONFIG: Record<OperationStatus, { label: string; couleur: string; bg: string }> = {
  a_venir:  { label: 'À venir',  couleur: '#6b7f8f', bg: '#f1f5f9' },
  en_cours: { label: 'En cours', couleur: '#1e7aad', bg: '#e8f4fc' },
  terminee: { label: 'Terminée', couleur: '#16a34a', bg: '#dcfce7' },
}

function fmtH(h: number) {
  const hh = Math.floor(h)
  const mm = Math.round((h % 1) * 60)
  return `${hh}h${mm.toString().padStart(2, '0')}`
}

function todayStr() {
  return new Date().toISOString().split('T')[0]
}

type Action = 'demarrer' | 'rouvrir'

interface DayStats {
  operateursPresents: number
  operateursTotal: number
  heuresRealisees: number
  abrasifConsomme: number
  abrasifPrevu: number
  nbPhotos: number
  nbReservesOuvertes: number
  nbSignalementsEnAttente: number
  checklistFaite: boolean | null
  blocageActif: { started_at: string; type: string; description: string | null } | null
  instJourneeOk: boolean | null
}

export default function ChefChantierPage() {
  const navigate = useNavigate()
  const { worksite, operations, loading, error, refresh } = useWorksite()
  const { user, verifyPin } = useAuth()

  const hourNow = new Date().getHours()
  const [guideOpen, setGuideOpen] = useState(hourNow < 10)
  const guideAutoClosedRef = useRef(hourNow >= 10)

  const [operators, setOperators] = useState<{ id: string; name: string; initials: string; entry: { id: string; clock_in: string; clock_out: string | null } | null }[]>([])
  const [pointing,  setPointing]  = useState<string | null>(null)
  const [confirmPointing, setConfirmPointing] = useState<{ userId: string; type: 'in' | 'out'; entryId?: string; name: string } | null>(null)

  const [action,             setAction]             = useState<Action | null>(null)
  const [opCible,            setOpCible]            = useState<Operation | null>(null)
  const [pinErreur,          setPinErreur]          = useState<string | null>(null)
  const [pinLoading,         setPinLoading]         = useState(false)
  const [showChecklistDebut, setShowChecklistDebut] = useState(false)
  const [forceStart,         setForceStart]         = useState(false)
  const [worksiteType,       setWorksiteType]       = useState<WorksiteType | null>(null)
  const [statsLoading,       setStatsLoading]       = useState(true)
  const [stats, setStats] = useState<DayStats>({
    operateursPresents: 0, operateursTotal: 0,
    heuresRealisees: 0,
    abrasifConsomme: 0, abrasifPrevu: 0,
    nbPhotos: 0, nbReservesOuvertes: 0, nbSignalementsEnAttente: 0,
    checklistFaite: null, blocageActif: null,
    instJourneeOk: null,
  })

  const loadStats = useCallback(async () => {
    if (!worksite) return
    const today = todayStr()
    setStatsLoading(true)

    const [
      { data: checklist },
      { data: timeentries },
      { data: allUsers },
      { data: reservesData },
      { data: blocageData },
      { data: photosData },
      { data: abrasifPlanifie },
      { data: abrasifEcarts },
      { data: signalementsData },
    ] = await Promise.all([
      supabase.from('checklist_instances').select('id').eq('worksite_id', worksite.id).eq('date', today).limit(1),
      supabase.from('timeentries').select('id,clock_in,clock_out,pause_min,user_id').eq('worksite_id', worksite.id).eq('date', today),
      supabase.from('users').select('id, name, initials, role').in('role', ['operator', 'chef']).eq('current_worksite_id', worksite.id).limit(50),
      supabase.from('reserves').select('id').eq('worksite_id', worksite.id).eq('status', 'ouverte').limit(200),
      supabase.from('blocages').select('started_at,type,description').eq('worksite_id', worksite.id).is('resolved_at', null).order('started_at', { ascending: false }).limit(1),
      supabase.from('photos').select('id').eq('worksite_id', worksite.id).gte('taken_at', today + 'T00:00:00').lte('taken_at', today + 'T23:59:59').limit(500),
      supabase.from('consumables_planned').select('qty_planned').eq('worksite_id', worksite.id).eq('kind', 'abrasif').limit(50),
      supabase.from('consumables_variances').select('qty_extra').eq('worksite_id', worksite.id).eq('kind', 'abrasif').limit(200),
      supabase.from('requests').select('id').eq('worksite_id', worksite.id).eq('handled', false).limit(100),
    ])

    let heuresRealisees = 0
    const presentIds = new Set<string>()
    for (const e of timeentries ?? []) {
      presentIds.add(e.user_id)
      if (e.clock_out) {
        const [ih, im] = e.clock_in.split(':').map(Number)
        const [oh, om] = e.clock_out.split(':').map(Number)
        heuresRealisees += Math.max(0, (oh * 60 + om - ih * 60 - im - (e.pause_min ?? 0)) / 60)
      }
    }

    /* Vérifier si la journée installation a été démarrée aujourd'hui */
    let instJourneeOk: boolean | null = null
    const { data: instData } = await supabase
      .from('installations').select('id')
      .eq('chantier_id', worksite.id).eq('statut', 'actif').maybeSingle()
    if (instData) {
      const { data: journeeInst } = await supabase
        .from('journees_installation').select('id, heure_fin')
        .eq('installation_id', instData.id).eq('date', today).maybeSingle()
      instJourneeOk = journeeInst ? !journeeInst.heure_fin : false
    }

    const usersTyped = (allUsers ?? []) as { id: string; name: string; initials: string; role: string }[]
    const teByUser: Record<string, { id: string; clock_in: string; clock_out: string | null }> = {}
    for (const te of timeentries ?? []) {
      teByUser[te.user_id] = { id: te.id, clock_in: te.clock_in, clock_out: te.clock_out ?? null }
    }
    setOperators(
      usersTyped
        .filter(u => u.role === 'operator')
        .map(u => ({ id: u.id, name: u.name, initials: u.initials, entry: teByUser[u.id] ?? null }))
    )

    setStats({
      operateursPresents:      presentIds.size,
      operateursTotal:         usersTyped.filter(u => u.role === 'operator').length,
      heuresRealisees,
      abrasifConsomme:         (abrasifEcarts ?? []).reduce((s, e) => s + e.qty_extra, 0),
      abrasifPrevu:            (abrasifPlanifie ?? []).reduce((s, p) => s + p.qty_planned, 0),
      nbPhotos:                (photosData ?? []).length,
      nbReservesOuvertes:      (reservesData ?? []).length,
      nbSignalementsEnAttente: (signalementsData ?? []).length,
      checklistFaite:          (checklist ?? []).length > 0,
      blocageActif:            blocageData?.[0] ?? null,
      instJourneeOk,
    })
    setStatsLoading(false)
  }, [worksite])

  function nowTime() {
    const n = new Date()
    return `${n.getHours().toString().padStart(2,'0')}:${n.getMinutes().toString().padStart(2,'0')}:00`
  }

  async function quickPointIn(userId: string) {
    if (!worksite) return
    setConfirmPointing(null)
    setPointing(userId)
    await supabase.from('timeentries').insert({
      user_id: userId, worksite_id: worksite.id,
      operation_id: opEnCours?.id ?? null,
      date: todayStr(), clock_in: nowTime(), source: 'tablette',
    })
    await loadStats()
    setPointing(null)
  }

  async function quickPointOut(userId: string, entryId: string) {
    setConfirmPointing(null)
    setPointing(userId)
    await supabase.from('timeentries').update({ clock_out: nowTime() }).eq('id', entryId)
    await loadStats()
    setPointing(null)
  }

  useEffect(() => {
    if (!worksite) return
    loadStats()
    if (worksite.worksite_type_id) {
      supabase.from('worksite_types').select('*').eq('id', worksite.worksite_type_id).maybeSingle()
        .then(({ data }) => setWorksiteType(data as WorksiteType | null))
    }
  }, [worksite, loadStats])

  /* Auto-refresh quand le chef revient sur l'onglet */
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') {
        loadStats()
        refresh()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [loadStats, refresh])

  const opEnCours           = operations.find(o => o.status === 'en_cours') ?? null
  const prochaineDemarrable = !opEnCours ? (operations.find(o => o.status === 'a_venir') ?? null) : null

  /* Auto-repli du guide quand toutes les étapes du matin sont faites */
  useEffect(() => {
    if (
      !statsLoading &&
      !guideAutoClosedRef.current &&
      stats.checklistFaite === true &&
      !!opEnCours &&
      stats.operateursPresents > 0
    ) {
      guideAutoClosedRef.current = true
      setGuideOpen(false)
    }
  }, [statsLoading, stats.checklistFaite, opEnCours?.id, stats.operateursPresents])
  const nbTerminees         = operations.filter(o => o.status === 'terminee').length
  const progression         = operations.length > 0 ? Math.round((nbTerminees / operations.length) * 100) : 0
  const plannedH            = operations.reduce((s, o) => s + (o.planned_hours ?? 0), 0)
  const dateLabel           = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  function ouvrirAction(op: Operation, a: Action) { setOpCible(op); setAction(a); setPinErreur(null) }
  function fermerModal() { setAction(null); setOpCible(null); setPinErreur(null) }

  async function confirmerAction(pin: string) {
    if (!opCible || !user) return
    setPinLoading(true); setPinErreur(null)
    if (!(await verifyPin(pin))) { setPinErreur('PIN incorrect. Réessaie.'); setPinLoading(false); return }

    if (action === 'demarrer') {
      const { error: err } = await supabase.from('operations')
        .update({ status: 'en_cours', started_at: new Date().toISOString() }).eq('id', opCible.id)
      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
      void supabase.from('journal').insert({
        type: 'operation_start', author: user.id, role: user.role, at: new Date().toISOString(),
        action: `Démarrage — ${opCible.custom_label ?? opCible.type}${forceStart ? ' [SANS CHECKLIST]' : ''}`,
        detail: { chantier: worksite?.name, worksite_id: worksite?.id, operation: opCible.custom_label ?? opCible.type, ...(forceStart ? { checklist_ignoree: true } : {}) },
      })
    }
    if (action === 'rouvrir') {
      const { error: err } = await supabase.from('operations')
        .update({ status: 'en_cours', reopened: true, validated_at: null, validated_by: null }).eq('id', opCible.id)
      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
      if (opEnCours) {
        await supabase.from('operations').update({ status: 'a_venir', started_at: null }).eq('id', opEnCours.id)
      }
      void supabase.from('journal').insert({
        type: 'operation_start', author: user.id, role: user.role, at: new Date().toISOString(),
        action: `Réouverture — ${opCible.custom_label ?? opCible.type}`,
        detail: { chantier: worksite?.name, worksite_id: worksite?.id, operation: opCible.custom_label ?? opCible.type, reouverture: true },
      })
    }
    setPinLoading(false); fermerModal(); refresh()
  }

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  if (error || !worksite) return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
      <p>{error ?? 'Aucun chantier actif.'}</p>
    </div>
  )

  /* Alertes actives — ordre sévérité : rouge > orange > jaune */
  type Alerte = { type: string; label: string; color: string; bg: string; onClick?: () => void }
  const alertes: Alerte[] = [
    stats.blocageActif
      ? { type: 'blocage', label: 'Blocage chantier actif', color: '#7f1d1d', bg: '#fee2e2', onClick: () => navigate('/chef/signalements') }
      : null,
    stats.nbReservesOuvertes > 0
      ? { type: 'reserves', label: `${stats.nbReservesOuvertes} réserve(s) ouverte(s)`, color: '#9a3412', bg: '#fff7ed', onClick: () => navigate('/chef/valider') }
      : null,
    (stats.operateursPresents < stats.operateursTotal && stats.operateursTotal > 0)
      ? { type: 'pointage', label: `${stats.operateursTotal - stats.operateursPresents} opérateur(s) non pointé(s)`, color: '#92400e', bg: '#fef3c7', onClick: () => navigate('/chef/equipe') }
      : null,
  ].filter(Boolean) as Alerte[]

  /* Action prioritaire chef — montrée quand le guide est fermé */
  type ChefAction = { niveau: 'urgence' | 'action' | 'ok'; titre: string; detail?: string; btn?: string; onBtn?: () => void } | null
  const chefAction: ChefAction = (() => {
    if (statsLoading) return null
    if (stats.blocageActif)
      return { niveau: 'urgence', titre: 'Blocage actif — équipe arrêtée', detail: 'Lève le blocage pour que les opérateurs puissent reprendre.', btn: 'Voir', onBtn: () => navigate('/chef/signalements') }
    if (stats.checklistFaite === false && !opEnCours)
      return { niveau: 'action', titre: 'Checklist du matin à faire', detail: 'Obligatoire avant de démarrer l\'opération.', btn: 'Faire', onBtn: () => setShowChecklistDebut(true) }
    if (!opEnCours && prochaineDemarrable)
      return { niveau: 'action', titre: `Démarre — ${opLabel(prochaineDemarrable)}`, detail: 'Lance l\'opération avec ton PIN pour que l\'équipe puisse commencer.', btn: 'Démarrer', onBtn: () => ouvrirAction(prochaineDemarrable, 'demarrer') }
    if (opEnCours && stats.operateursPresents === 0 && stats.operateursTotal > 0)
      return { niveau: 'action', titre: 'Aucun opérateur pointé', detail: `${stats.operateursTotal} opérateur${stats.operateursTotal > 1 ? 's' : ''} sur le chantier — pense à les pointer.`, btn: 'Pointer', onBtn: () => navigate('/chef/equipe') }
    if (opEnCours && stats.operateursPresents > 0 && new Date().getHours() >= 16)
      return { niveau: 'action', titre: `Pense à valider en fin de journée`, detail: `${opLabel(opEnCours)} — valide avant que les opérateurs partent.`, btn: 'Valider', onBtn: () => navigate('/chef/valider') }
    return null
  })()

  return (
    <div>

      {/* ── 1. En-tête chantier ── */}
      <div className="card" style={{ marginBottom: '0.75rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.1rem' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: '0 0 0.1rem', fontSize: '0.75rem', color: 'var(--color-texte-doux)', textTransform: 'capitalize' }}>{dateLabel}</p>
            <h1 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 0.1rem', lineHeight: 1.25 }}>
              Bonjour {user?.name?.split(' ')[0]} — {worksite.name}
            </h1>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>{worksite.client} · {worksite.location}</p>
          </div>
        </div>
        <div style={{ marginTop: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.3rem' }}>
            <span style={{ color: 'var(--color-texte-doux)' }}>{nbTerminees}/{operations.length} étapes terminées</span>
            <span style={{ fontWeight: 700, color: 'var(--color-ydem-dark)' }}>{progression}%</span>
          </div>
          <div style={{ height: '10px', background: '#c8dff0', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progression}%`, background: 'var(--color-ydem)', borderRadius: '999px', transition: 'width 0.4s' }} />
          </div>
        </div>
      </div>

      {/* ── Action attendue maintenant (chef) — visible quand guide fermé ── */}
      {chefAction && !guideOpen && (
        <ActionAttendue
          niveau={chefAction.niveau}
          titre={chefAction.titre}
          detail={chefAction.detail}
          btnLabel={chefAction.btn}
          onAction={chefAction.onBtn}
        />
      )}

      {/* ── 2. Guide démarrage journée (repliable) ── */}
      <div className="card" style={{ marginBottom: '0.75rem', padding: '0.85rem 1rem' }}>
        <button
          onClick={() => setGuideOpen(v => !v)}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', background: 'none', border: 'none', padding: 0, cursor: 'pointer', marginBottom: guideOpen ? '0.75rem' : 0 }}
        >
          <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            Démarrage journée
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {!guideOpen && stats.checklistFaite === true && !!opEnCours && stats.operateursPresents > 0 && (
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#16a34a' }}>Journée démarrée ✓</span>
            )}
            <ChevronDown size={16} color="var(--color-texte-doux)" style={{ transform: guideOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
          </div>
        </button>

        {guideOpen && (<>

        {/* ── Étape 1 : Checklist du matin ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--color-bordure)' }}>
          <div style={{ width: '2rem', height: '2rem', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: stats.checklistFaite ? '#dcfce7' : stats.checklistFaite === false ? '#fff7ed' : 'var(--color-fond)', border: `2px solid ${stats.checklistFaite ? '#16a34a' : stats.checklistFaite === false ? '#d97706' : 'var(--color-bordure)'}` }}>
            {stats.checklistFaite
              ? <CheckCircle size={14} color="#16a34a" />
              : stats.checklistFaite === false
                ? <AlertTriangle size={14} color="#d97706" />
                : <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>1</span>
            }
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700 }}>Checklist du matin</p>
            <p style={{ margin: 0, fontSize: '0.72rem', color: stats.checklistFaite ? '#16a34a' : stats.checklistFaite === false ? '#d97706' : 'var(--color-texte-doux)', fontWeight: 600 }}>
              {stats.checklistFaite === true ? 'Validée ✓' : stats.checklistFaite === false ? 'Non faite — obligatoire' : '…'}
            </p>
          </div>
          {stats.checklistFaite === false && (
            <button className="btn" style={{ background: '#ea580c', color: '#fff', padding: '0.4rem 0.75rem', fontSize: '0.8rem', fontWeight: 700, minHeight: '2rem', borderRadius: '0.5rem' }}
              onClick={() => setShowChecklistDebut(true)}>
              <ClipboardCheck size={15} /> Faire
            </button>
          )}
        </div>

        {/* ── Étape 2 : Opération ── */}
        <div style={{ paddingTop: '0.75rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--color-bordure)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: opEnCours || (prochaineDemarrable && !forceStart) || forceStart ? '0.6rem' : 0 }}>
            <div style={{ width: '2rem', height: '2rem', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: opEnCours ? 'var(--color-ydem-light)' : prochaineDemarrable ? (stats.checklistFaite ? '#fef9c3' : '#fff7ed') : '#dcfce7', border: `2px solid ${opEnCours ? 'var(--color-ydem)' : prochaineDemarrable ? (stats.checklistFaite ? '#ca8a04' : '#d97706') : '#16a34a'}` }}>
              {opEnCours
                ? <Loader size={13} color="var(--color-ydem)" style={{ animation: 'spin 2s linear infinite' }} />
                : !prochaineDemarrable
                  ? <CheckCircle size={14} color="#16a34a" />
                  : <span style={{ fontSize: '0.72rem', fontWeight: 700, color: stats.checklistFaite ? '#ca8a04' : '#d97706' }}>2</span>
              }
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700 }}>Opération</p>
              <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 600, color: opEnCours ? 'var(--color-ydem-dark)' : !prochaineDemarrable ? '#16a34a' : stats.checklistFaite ? '#92400e' : '#d97706' }}>
                {opEnCours
                  ? `${opLabel(opEnCours)} — en cours`
                  : prochaineDemarrable
                    ? `${opLabel(prochaineDemarrable)} — à démarrer${stats.checklistFaite === false ? ' ⚠ sans checklist' : ''}`
                    : 'Toutes les étapes terminées ✓'
                }
              </p>
            </div>
          </div>

          {/* Boutons opération */}
          {opEnCours && (
            <button className="btn btn-primary btn-lg btn-full" style={{ minHeight: '44px' }} onClick={() => navigate('/chef/valider')}>
              <CheckSquare size={18} /> Valider — {opLabel(opEnCours)}
            </button>
          )}

          {prochaineDemarrable && !forceStart && stats.checklistFaite !== false && (
            <button className="btn btn-primary btn-lg btn-full" style={{ minHeight: '44px' }}
              onClick={() => ouvrirAction(prochaineDemarrable, 'demarrer')}>
              <Play size={18} /> Démarrer — {opLabel(prochaineDemarrable)}
            </button>
          )}

          {prochaineDemarrable && !forceStart && stats.checklistFaite === false && (
            <button className="btn btn-lg btn-full" style={{ background: '#d97706', color: '#fff', minHeight: '44px' }}
              onClick={() => setForceStart(true)}>
              <Play size={18} /> Démarrer sans checklist…
            </button>
          )}

          {prochaineDemarrable && forceStart && (
            <div style={{ background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: '0.65rem', padding: '0.75rem' }}>
              <p style={{ margin: '0 0 0.6rem', fontSize: '0.82rem', color: '#92400e', fontWeight: 600 }}>
                ⚠ La checklist du matin n'a pas été faite. Forcer l'ouverture ?
              </p>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button className="btn btn-secondary" style={{ flex: 1, minHeight: '2.5rem' }} onClick={() => setForceStart(false)}>
                  Annuler
                </button>
                <button className="btn btn-lg" style={{ flex: 2, background: '#d97706', color: '#fff', minHeight: '2.5rem' }}
                  onClick={() => { setForceStart(false); ouvrirAction(prochaineDemarrable, 'demarrer') }}>
                  Oui, forcer avec PIN →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Étape 3 : Équipe ── */}
        <div style={{ paddingTop: '0.75rem', paddingBottom: stats.instJourneeOk !== null ? '0.75rem' : 0, borderBottom: stats.instJourneeOk !== null ? '1px solid var(--color-bordure)' : 'none' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: operators.length > 0 ? '0.55rem' : 0 }}>
            <div style={{ width: '2rem', height: '2rem', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: stats.operateursPresents > 0 ? 'var(--color-ydem-light)' : 'var(--color-fond)', border: `2px solid ${stats.operateursPresents > 0 ? 'var(--color-ydem)' : 'var(--color-bordure)'}` }}>
              {stats.operateursPresents > 0
                ? <Users size={13} color="var(--color-ydem-dark)" />
                : <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>3</span>
              }
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700 }}>Équipe & pointage</p>
              <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>
                {statsLoading ? '…' : `${stats.operateursPresents}/${operators.length} pointé${stats.operateursPresents > 1 ? 's' : ''}`}
                {!opEnCours && stats.operateursPresents > 0 && (
                  <span style={{ color: '#d97706', marginLeft: '0.35rem' }}>⚠ sans opération ouverte</span>
                )}
              </p>
            </div>
          </div>

          {/* Liste opérateurs — pointage rapide */}
          {operators.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginBottom: '0.5rem' }}>
              {operators.map(op => (
                <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.45rem 0.65rem', borderRadius: '0.55rem', background: (op.entry?.clock_in && !op.entry.clock_out) ? 'var(--color-ydem-light)' : op.entry?.clock_out ? '#f0fdf4' : 'var(--color-fond)', border: `1px solid ${op.entry?.clock_in && !op.entry.clock_out ? 'var(--color-ydem)' : op.entry?.clock_out ? '#86efac' : 'var(--color-bordure)'}` }}>
                  <div style={{ width: '1.85rem', height: '1.85rem', borderRadius: '50%', flexShrink: 0, background: (op.entry?.clock_in && !op.entry.clock_out) ? 'var(--color-ydem)' : op.entry?.clock_out ? '#dcfce7' : '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 800, color: (op.entry?.clock_in && !op.entry.clock_out) ? '#fff' : op.entry?.clock_out ? '#16a34a' : 'var(--color-texte-doux)' }}>
                    {op.initials}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{op.name}</p>
                    <p style={{ margin: 0, fontSize: '0.68rem', fontWeight: 600, color: op.entry?.clock_in ? (op.entry.clock_out ? '#16a34a' : 'var(--color-ydem-dark)') : 'var(--color-texte-doux)' }}>
                      {op.entry?.clock_in
                        ? `${op.entry.clock_in.substring(0,5)}${op.entry.clock_out ? ` → ${op.entry.clock_out.substring(0,5)}` : ' — en cours'}`
                        : 'Pas encore pointé'}
                    </p>
                  </div>
                  {!op.entry?.clock_in && pointing !== op.id && (
                    confirmPointing?.userId === op.id ? (
                      <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                        <button onClick={() => quickPointIn(op.id)}
                          style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          ✓ Confirmer
                        </button>
                        <button onClick={() => setConfirmPointing(null)}
                          style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.4rem', padding: '0.3rem 0.5rem', fontSize: '0.75rem', cursor: 'pointer', color: 'var(--color-texte-doux)' }}>
                          ✕
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => setConfirmPointing({ userId: op.id, type: 'in', name: op.name })}
                        style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0, minHeight: '1.9rem' }}>
                        <LogIn size={13} /> Arrivée
                      </button>
                    )
                  )}
                  {pointing === op.id && (
                    <Loader size={16} style={{ animation: 'spin 1s linear infinite', flexShrink: 0, color: 'var(--color-ydem)' }} />
                  )}
                  {op.entry?.clock_in && !op.entry.clock_out && pointing !== op.id && (
                    confirmPointing?.userId === op.id ? (
                      <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                        <button onClick={() => quickPointOut(op.id, op.entry!.id)}
                          style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          ✓ Confirmer
                        </button>
                        <button onClick={() => setConfirmPointing(null)}
                          style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.4rem', padding: '0.3rem 0.5rem', fontSize: '0.75rem', cursor: 'pointer', color: 'var(--color-texte-doux)' }}>
                          ✕
                        </button>
                      </div>
                    ) : (
                      <button onClick={() => setConfirmPointing({ userId: op.id, type: 'out', entryId: op.entry!.id, name: op.name })}
                        style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.3rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0, minHeight: '1.9rem' }}>
                        <LogOutIcon size={13} /> Sortie
                      </button>
                    )
                  )}
                  {op.entry?.clock_out && <CheckCircle size={16} color="#16a34a" style={{ flexShrink: 0 }} />}
                </div>
              ))}
            </div>
          )}

          <button onClick={() => navigate('/chef/equipe')}
            style={{ background: 'none', border: 'none', padding: '0.15rem 0', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--color-ydem-dark)', fontWeight: 600, textDecoration: 'underline' }}>
            Gérer l'équipe complète →
          </button>
        </div>

        {/* ── Étape 4 : Installation ── */}
        {stats.instJourneeOk !== null && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingTop: '0.75rem' }}>
            <div style={{ width: '2rem', height: '2rem', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: stats.instJourneeOk ? '#dcfce7' : '#fff7ed', border: `2px solid ${stats.instJourneeOk ? '#16a34a' : '#d97706'}` }}>
              {stats.instJourneeOk
                ? <CheckCircle size={14} color="#16a34a" />
                : <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#d97706' }}>4</span>
              }
            </div>
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700 }}>Installation sablage</p>
              <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 600, color: stats.instJourneeOk ? '#16a34a' : '#d97706' }}>
                {statsLoading ? '…' : stats.instJourneeOk ? 'Journée démarrée ✓' : 'Journée pas encore démarrée'}
              </p>
            </div>
            <button className="btn" style={{ background: stats.instJourneeOk ? 'var(--color-ydem)' : '#d97706', color: '#fff', padding: '0.4rem 0.75rem', fontSize: '0.8rem', fontWeight: 700, minHeight: '2rem', borderRadius: '0.5rem' }}
              onClick={() => navigate(stats.instJourneeOk ? '/chef/installation/terrain' : '/chef/installation/demarrage')}>
              {stats.instJourneeOk ? 'Terrain →' : 'Démarrer →'}
            </button>
          </div>
        )}
        </>)}
      </div>

      {/* ── 2. Alertes actives ── */}
      {alertes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '1rem' }}>
          {alertes.map(a => (
            <button key={a.type} onClick={a.onClick}
              style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: a.bg, borderRadius: '0.65rem', padding: '0.65rem 0.85rem', border: 'none', cursor: 'pointer', width: '100%', textAlign: 'left', minHeight: '48px' }}>
              <AlertTriangle size={16} color={a.color} style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.85rem', fontWeight: 600, color: a.color, flex: 1 }}>{a.label}</span>
              <ChevronRight size={15} color={a.color} />
            </button>
          ))}
        </div>
      )}

      {/* ── 3. Blocage actif (carte détaillée) ── */}
      {stats.blocageActif && (
        <div style={{ marginBottom: '1rem', padding: '1rem', borderRadius: '0.75rem', background: '#fee2e2', border: '2px solid #dc2626' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.4rem' }}>
            <AlertCircle size={20} color="#dc2626" style={{ flexShrink: 0 }} />
            <span style={{ fontWeight: 700, fontSize: '1rem', color: '#7f1d1d', flex: 1 }}>
              {BLOCAGE_LABELS[stats.blocageActif.type as BlocageType] ?? 'Blocage chantier'}
            </span>
            <span style={{ fontSize: '0.78rem', color: '#dc2626', fontWeight: 600 }}>
              {new Date(stats.blocageActif.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>
          {stats.blocageActif.description && (
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#7f1d1d', lineHeight: 1.4 }}>
              {stats.blocageActif.description}
            </p>
          )}
        </div>
      )}


      {/* ── 5. Récap du jour ── */}
      <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Récap du jour
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1rem' }}>
        {[
          {
            icon: <Users size={18} color="var(--color-ydem)" />,
            label: 'Équipe',
            value: statsLoading ? '…' : `${stats.operateursPresents}/${stats.operateursTotal}`,
            sub: 'opérateurs pointés',
          },
          {
            icon: <Clock size={18} color="var(--color-ydem)" />,
            label: 'Heures',
            value: statsLoading ? '…' : fmtH(stats.heuresRealisees),
            sub: plannedH > 0 ? `sur ${plannedH}h prévues` : 'réalisées aujourd\'hui',
          },
          {
            icon: <Package size={18} color="var(--color-ydem)" />,
            label: 'Abrasif',
            value: statsLoading ? '…' : `${stats.abrasifConsomme} kg`,
            sub: stats.abrasifPrevu > 0 ? `sur ${stats.abrasifPrevu} kg prévus` : 'consommé',
          },
          {
            icon: <Camera size={18} color="var(--color-ydem)" />,
            label: 'Photos',
            value: statsLoading ? '…' : String(stats.nbPhotos),
            sub: 'ajoutées aujourd\'hui',
          },
        ].map(card => (
          <div key={card.label} className="card" style={{ padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              {card.icon}
              <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{card.label}</span>
            </div>
            <span style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--color-texte)', lineHeight: 1 }}>{card.value}</span>
            <span style={{ fontSize: '0.7rem', color: 'var(--color-texte-doux)', lineHeight: 1.2 }}>{card.sub}</span>
          </div>
        ))}
      </div>

      {/* ── 6. Étapes ── */}
      <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Étapes
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', marginBottom: '1rem' }}>
        {operations.map((op, i) => {
          const cfg = STATUT_CONFIG[op.status]
          return (
            <div key={op.id} style={{ padding: '0.6rem 0.9rem', background: 'var(--color-surface)', borderRadius: '0.65rem', border: `1px solid ${op.status === 'en_cours' ? 'var(--color-ydem)' : 'var(--color-bordure)'}`, opacity: op.status === 'a_venir' ? 0.5 : 1, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div style={{ color: cfg.couleur, flexShrink: 0 }}>
                {op.status === 'terminee' ? <CheckCircle size={17} /> : op.status === 'en_cours' ? <Loader size={17} style={{ animation: 'spin 2s linear infinite' }} /> : <Circle size={17} />}
              </div>
              <span style={{ fontSize: '0.85rem', flex: 1 }}>
                <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.3rem', fontSize: '0.75rem' }}>{i + 1}.</span>
                {opLabel(op)}
                {op.reopened && <span style={{ marginLeft: '0.35rem', fontSize: '0.7rem', color: 'var(--color-alerte-orange)', fontWeight: 600 }}>(réouverture)</span>}
              </span>
              <span style={{ background: cfg.bg, color: cfg.couleur, borderRadius: '999px', padding: '0.08rem 0.5rem', fontSize: '0.68rem', fontWeight: 700, flexShrink: 0 }}>
                {cfg.label}
              </span>
              {op.status === 'terminee' && (
                <button onClick={() => ouvrirAction(op, 'rouvrir')}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem', color: 'var(--color-texte-doux)' }}>
                  <RotateCcw size={14} />
                </button>
              )}
            </div>
          )
        })}
      </div>


      {/* ── Accès rapides ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <button onClick={() => navigate('/chef/consommables')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.85rem 1rem', background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)', borderRadius: '0.75rem', cursor: 'pointer', textAlign: 'left' }}>
          <Package size={18} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-texte)' }}>Consommables</span>
        </button>
        <button onClick={() => navigate('/chef/rapport')}
          style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.85rem 1rem', background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)', borderRadius: '0.75rem', cursor: 'pointer', textAlign: 'left' }}>
          <FileText size={18} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-texte)' }}>Rapport</span>
        </button>
      </div>
      <button onClick={() => navigate('/chef/signalements')}
        style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.75rem 1rem', background: 'var(--color-surface)', border: '1.5px solid var(--color-bordure)', borderRadius: '0.75rem', cursor: 'pointer', textAlign: 'left', width: '100%', boxSizing: 'border-box', marginBottom: '1rem' }}>
        <Bell size={18} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
        <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-texte)', flex: 1 }}>Signalements équipe</span>
        {stats.nbSignalementsEnAttente > 0 && (
          <span style={{ background: 'var(--color-alerte-rouge)', color: '#fff', borderRadius: '999px', fontSize: '0.68rem', fontWeight: 800, padding: '0.1rem 0.5rem' }}>
            {stats.nbSignalementsEnAttente}
          </span>
        )}
      </button>

      {/* Modals */}
      {action && opCible && (
        <PinModal
          titre={action === 'rouvrir' ? `Rouvrir — ${opLabel(opCible)}` : `Démarrer — ${opLabel(opCible)}`}
          description={action === 'rouvrir' ? 'Saisis ton PIN chef pour rouvrir cette opération.' : 'Saisis ton PIN chef pour confirmer le démarrage.'}
          onConfirm={confirmerAction}
          onCancel={fermerModal}
          erreur={pinErreur}
          loading={pinLoading}
        />
      )}

      {showChecklistDebut && worksite && (
        <ChecklistDebutModal
          worksiteId={worksite.id}
          customDebut={(opEnCours?.step_checklist_debut?.length ? opEnCours.step_checklist_debut : worksiteType?.checklist_debut) ?? undefined}
          customDebutConfine={(opEnCours?.step_checklist_debut_confine?.length ? opEnCours.step_checklist_debut_confine : worksiteType?.checklist_debut_confine) ?? undefined}
          stepLabel={opEnCours?.custom_label ?? undefined}
          onClose={() => setShowChecklistDebut(false)}
          onDone={() => { setShowChecklistDebut(false); loadStats() }}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
