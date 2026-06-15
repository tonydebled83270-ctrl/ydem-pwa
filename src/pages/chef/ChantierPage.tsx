import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { opLabel, BLOCAGE_LABELS, type Operation, type OperationStatus, type WorksiteType, type BlocageType } from '@/types'
import type { Worksite } from '@/types'
import {
  CheckCircle, Circle, Loader, Play, CheckSquare, RotateCcw,
  AlertTriangle, ClipboardCheck, Users, Camera, Package,
  ChevronRight, Clock, AlertCircle, ChevronsUpDown,
} from 'lucide-react'
import PinModal from '@/components/PinModal'
import ChecklistDebutModal from '@/components/ChecklistDebutModal'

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
  checklistFaite: boolean | null
  blocageActif: { started_at: string; type: string; description: string | null } | null
}

export default function ChefChantierPage() {
  const navigate = useNavigate()
  const { worksite, operations, loading, error, refresh } = useWorksite()
  const { user } = useAuth()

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
    nbPhotos: 0, nbReservesOuvertes: 0,
    checklistFaite: null, blocageActif: null,
  })

  /* Sélecteur de chantier */
  const [allWorksites,  setAllWorksites]  = useState<Worksite[]>([])
  const [switching,     setSwitching]     = useState(false)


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
    ] = await Promise.all([
      supabase.from('checklist_instances').select('id').eq('worksite_id', worksite.id).eq('date', today).limit(1),
      supabase.from('timeentries').select('clock_in,clock_out,pause_min,user_id').eq('worksite_id', worksite.id).eq('date', today),
      supabase.from('users').select('id').in('role', ['operator', 'chef']),
      supabase.from('reserves').select('id').eq('worksite_id', worksite.id).eq('status', 'ouverte'),
      supabase.from('blocages').select('started_at,type,description').eq('worksite_id', worksite.id).is('resolved_at', null).order('started_at', { ascending: false }).limit(1),
      supabase.from('photos').select('id').eq('worksite_id', worksite.id).gte('taken_at', today + 'T00:00:00').lte('taken_at', today + 'T23:59:59'),
      supabase.from('consumables_planned').select('qty_planned').eq('worksite_id', worksite.id).eq('kind', 'abrasif'),
      supabase.from('consumables_variances').select('qty_extra').eq('worksite_id', worksite.id).eq('kind', 'abrasif'),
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

    setStats({
      operateursPresents:  presentIds.size,
      operateursTotal:     (allUsers ?? []).length,
      heuresRealisees,
      abrasifConsomme:     (abrasifEcarts ?? []).reduce((s, e) => s + e.qty_extra, 0),
      abrasifPrevu:        (abrasifPlanifie ?? []).reduce((s, p) => s + p.qty_planned, 0),
      nbPhotos:            (photosData ?? []).length,
      nbReservesOuvertes:  (reservesData ?? []).length,
      checklistFaite:      (checklist ?? []).length > 0,
      blocageActif:        blocageData?.[0] ?? null,
    })
    setStatsLoading(false)
  }, [worksite])

  useEffect(() => {
    if (!worksite) return
    loadStats()
    if (worksite.worksite_type_id) {
      supabase.from('worksite_types').select('*').eq('id', worksite.worksite_type_id).maybeSingle()
        .then(({ data }) => setWorksiteType(data as WorksiteType | null))
    }
  }, [worksite, loadStats])

  /* Auto-popup : si checklist du matin non faite → ouvre la modale automatiquement */
  useEffect(() => {
    if (!statsLoading && stats.checklistFaite === false && !showChecklistDebut) {
      setShowChecklistDebut(true)
    }
  }, [statsLoading, stats.checklistFaite])

  /* Charge tous les chantiers pour le sélecteur */
  useEffect(() => {
    supabase.from('worksites').select('id, name, status').neq('status', 'termine').order('created_at', { ascending: false })
      .then(({ data }) => setAllWorksites((data ?? []) as Worksite[]))
  }, [])

  async function switchWorksite(wsId: string) {
    if (!user || switching) return
    setSwitching(true)
    await supabase.from('users').update({ current_worksite_id: wsId }).eq('id', user.id)
    refresh()
    setSwitching(false)
  }


  const opEnCours           = operations.find(o => o.status === 'en_cours') ?? null
  const prochaineDemarrable = !opEnCours ? (operations.find(o => o.status === 'a_venir') ?? null) : null
  const nbTerminees         = operations.filter(o => o.status === 'terminee').length
  const progression         = operations.length > 0 ? Math.round((nbTerminees / operations.length) * 100) : 0
  const plannedH            = operations.reduce((s, o) => s + (o.planned_hours ?? 0), 0)
  const dateLabel           = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  function ouvrirAction(op: Operation, a: Action) { setOpCible(op); setAction(a); setPinErreur(null) }
  function fermerModal() { setAction(null); setOpCible(null); setPinErreur(null) }

  async function confirmerAction(pin: string) {
    if (!opCible || !user) return
    setPinLoading(true); setPinErreur(null)
    if (pin !== user.pin) { setPinErreur('PIN incorrect. Réessaie.'); setPinLoading(false); return }

    if (action === 'demarrer') {
      const { error: err } = await supabase.from('operations')
        .update({ status: 'en_cours', started_at: new Date().toISOString() }).eq('id', opCible.id)
      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
    }
    if (action === 'rouvrir') {
      const { error: err } = await supabase.from('operations')
        .update({ status: 'en_cours', reopened: true, validated_at: null, validated_by: null }).eq('id', opCible.id)
      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
      if (opEnCours) {
        await supabase.from('operations').update({ status: 'a_venir', started_at: null }).eq('id', opEnCours.id)
      }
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

  /* Alertes actives */
  type Alerte = { type: string; label: string; color: string; bg: string; onClick?: () => void }
  const alertes: Alerte[] = [
    stats.blocageActif
      ? { type: 'blocage', label: 'Blocage chantier actif', color: '#7f1d1d', bg: '#fee2e2', onClick: () => navigate('/chef/signalements') }
      : null,
    null, /* checklist visible directement en haut */
    (stats.operateursPresents < stats.operateursTotal && stats.operateursTotal > 0)
      ? { type: 'pointage', label: `${stats.operateursTotal - stats.operateursPresents} opérateur(s) non pointé(s)`, color: '#92400e', bg: '#fef3c7', onClick: () => navigate('/chef/equipe') }
      : null,
    stats.nbReservesOuvertes > 0
      ? { type: 'reserves', label: `${stats.nbReservesOuvertes} réserve(s) ouverte(s)`, color: '#9a3412', bg: '#fff7ed', onClick: () => navigate('/chef/valider') }
      : null,
  ].filter(Boolean) as Alerte[]

  return (
    <div>

      {/* ── 1. En-tête chantier ── */}
      <div className="card" style={{ marginBottom: '0.75rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.1rem' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: '0 0 0.1rem', fontSize: '0.75rem', color: 'var(--color-texte-doux)', textTransform: 'capitalize' }}>{dateLabel}</p>
            <h1 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 0.1rem', lineHeight: 1.25 }}>{worksite.name}</h1>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>{worksite.client} · {worksite.location}</p>
          </div>
          {/* Sélecteur de chantier */}
          {allWorksites.length > 1 && (
            <button
              onClick={() => {
                const menu = document.getElementById('ws-select')
                if (menu) { (menu as HTMLSelectElement).focus(); (menu as HTMLSelectElement).click() }
              }}
              style={{ background: 'none', border: '1px solid var(--color-ydem)', borderRadius: '0.45rem', padding: '0.3rem 0.5rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', flexShrink: 0, color: 'var(--color-ydem-dark)' }}
            >
              <ChevronsUpDown size={14} />
              <select
                id="ws-select"
                value={worksite.id}
                onChange={e => switchWorksite(e.target.value)}
                disabled={switching}
                style={{ border: 'none', background: 'transparent', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-ydem-dark)', cursor: 'pointer', outline: 'none', maxWidth: '120px' }}
              >
                {allWorksites.map(w => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </button>
          )}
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

      {/* ── 2. Guide démarrage journée (3 étapes) ── */}
      <div className="card" style={{ marginBottom: '0.75rem', padding: '0.85rem 1rem' }}>
        <p style={{ margin: '0 0 0.75rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
          Démarrage journée
        </p>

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', paddingTop: '0.75rem' }}>
          <div style={{ width: '2rem', height: '2rem', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: stats.operateursPresents > 0 ? 'var(--color-ydem-light)' : 'var(--color-fond)', border: `2px solid ${stats.operateursPresents > 0 ? 'var(--color-ydem)' : 'var(--color-bordure)'}` }}>
            {stats.operateursPresents > 0
              ? <Users size={13} color="var(--color-ydem-dark)" />
              : <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>3</span>
            }
          </div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700 }}>Équipe & pointage</p>
            <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>
              {statsLoading ? '…' : `${stats.operateursPresents}/${stats.operateursTotal} pointé${stats.operateursPresents > 1 ? 's' : ''}`}
              {!opEnCours && stats.operateursPresents > 0 && (
                <span style={{ color: '#d97706', marginLeft: '0.35rem' }}>⚠ sans opération ouverte</span>
              )}
            </p>
          </div>
          <button className="btn" style={{ background: 'var(--color-ydem)', color: '#fff', padding: '0.4rem 0.75rem', fontSize: '0.8rem', fontWeight: 700, minHeight: '2rem', borderRadius: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
            onClick={() => navigate('/chef/equipe')}>
            <Clock size={15} /> Pointer
          </button>
        </div>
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
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: '#7f1d1d', lineHeight: 1.4 }}>
              {stats.blocageActif.description}
            </p>
          )}
          <button className="btn btn-lg btn-full" style={{ background: '#dc2626', color: '#fff', minHeight: '48px' }}
            onClick={() => navigate('/chef/signalements')}>
            Voir le signalement →
          </button>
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

      {/* ── 8. Accès rapides ── */}
      <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Accès rapide
      </h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '1.5rem' }}>
        {[
          { label: 'Équipe & heures',  icon: <Users size={20} />,      path: '/chef/equipe' },
          { label: 'Consommables',     icon: <Package size={20} />,     path: '/chef/consommables' },
          { label: 'Réserves',         icon: <AlertCircle size={20} />, path: '/chef/valider' },
          { label: 'Signalements',     icon: <AlertTriangle size={20} />, path: '/chef/signalements' },
        ].map(btn => (
          <button key={btn.label} onClick={() => navigate(btn.path)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.9rem 1rem', minHeight: '48px', background: 'var(--color-surface)', border: '1px solid var(--color-bordure)', borderRadius: '0.75rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-texte)' }}>
            <span style={{ color: 'var(--color-ydem)' }}>{btn.icon}</span>
            {btn.label}
          </button>
        ))}
      </div>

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
