import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { opLabel, type Operation, type OperationStatus, type Request, type WorksiteType } from '@/types'
import { CheckCircle, Circle, Loader, Play, CheckSquare, RotateCcw, AlertTriangle, ClipboardCheck, Info, ShieldAlert, Package, Wrench } from 'lucide-react'
import PinModal from '@/components/PinModal'
import ChecklistDebutModal from '@/components/ChecklistDebutModal'

const STATUT_CONFIG: Record<OperationStatus, { label: string; couleur: string; bg: string }> = {
  a_venir:  { label: 'À venir',  couleur: '#6b7f8f', bg: '#f1f5f9' },
  en_cours: { label: 'En cours', couleur: '#1e7aad', bg: '#e8f4fc' },
  terminee: { label: 'Terminée', couleur: '#16a34a', bg: '#dcfce7' },
}

const LEVEL_CFG: Record<number, { bg: string; color: string; border: string }> = {
  1: { bg: '#e8f4fc', color: '#1e7aad', border: '#3FA0D6' },
  2: { bg: '#fff7ed', color: '#ea580c', border: '#fb923c' },
  3: { bg: '#fee2e2', color: '#dc2626', border: '#dc2626' },
}

const KIND_LABELS: Record<string, string> = {
  info:     'Information',
  materiel: 'Besoin matériel',
  panne:    'Panne / problème',
  securite: 'Urgence sécurité',
}

function KindIcon({ kind }: { kind: string }) {
  if (kind === 'materiel') return <Package size={16} />
  if (kind === 'panne')    return <Wrench size={16} />
  if (kind === 'securite') return <ShieldAlert size={16} />
  return <Info size={16} />
}

interface RequestEnrichi extends Request {
  user_name?: string
}

type Action = 'demarrer' | 'rouvrir'

export default function ChefChantierPage() {
  const navigate = useNavigate()
  const { worksite, operations, loading, error, refresh } = useWorksite()
  const { user } = useAuth()

  const [action,      setAction]      = useState<Action | null>(null)
  const [opCible,     setOpCible]     = useState<Operation | null>(null)
  const [pinErreur,   setPinErreur]   = useState<string | null>(null)
  const [pinLoading,  setPinLoading]  = useState(false)

  const [checklistFaite,     setChecklistFaite]     = useState<boolean | null>(null)
  const [showChecklistDebut, setShowChecklistDebut] = useState(false)
  const [worksiteType,       setWorksiteType]       = useState<WorksiteType | null>(null)

  /* Signalements en attente */
  const [signalements, setSignalements] = useState<RequestEnrichi[]>([])
  const [handling,     setHandling]     = useState<string | null>(null)

  useEffect(() => {
    if (!worksite) return

    /* Checklist du matin — faite aujourd'hui ? */
    const today = new Date().toISOString().split('T')[0]
    supabase
      .from('checklist_instances')
      .select('id')
      .eq('worksite_id', worksite.id)
      .eq('date', today)
      .limit(1)
      .then(({ data }) => setChecklistFaite((data ?? []).length > 0))

    /* Charge le type de chantier si défini */
    if (worksite.worksite_type_id) {
      supabase
        .from('worksite_types')
        .select('*')
        .eq('id', worksite.worksite_type_id)
        .maybeSingle()
        .then(({ data }) => setWorksiteType(data as WorksiteType | null))
    }
  }, [worksite])

  useEffect(() => {
    async function loadSignalements() {
      const { data: reqs } = await supabase
        .from('requests')
        .select('*')
        .eq('handled', false)
        .order('level', { ascending: false })
        .order('at', { ascending: false })

      if (!reqs || reqs.length === 0) { setSignalements([]); return }

      const userIds = [...new Set(reqs.map(r => r.user_id))]
      const { data: users } = await supabase.from('users').select('id, name').in('id', userIds)
      const uMap = Object.fromEntries((users ?? []).map(u => [u.id, u.name]))

      setSignalements(reqs.map(r => ({ ...r, user_name: uMap[r.user_id] })) as RequestEnrichi[])
    }
    loadSignalements()
  }, [])

  async function marquerTraite(id: string) {
    setHandling(id)
    await supabase.from('requests').update({ handled: true }).eq('id', id)
    setSignalements(prev => prev.filter(r => r.id !== id))
    setHandling(null)
  }

  const opEnCours           = operations.find(o => o.status === 'en_cours') ?? null
  const aUneEnCours         = opEnCours !== null
  const prochaineDemarrable = !aUneEnCours ? (operations.find(o => o.status === 'a_venir') ?? null) : null

  function ouvrirAction(op: Operation, a: Action) {
    setOpCible(op); setAction(a); setPinErreur(null)
  }

  function fermerModal() {
    setAction(null); setOpCible(null); setPinErreur(null)
  }

  async function confirmerAction(pin: string) {
    if (!opCible || !user) return
    setPinLoading(true); setPinErreur(null)

    if (pin !== user.pin) {
      setPinErreur('PIN incorrect. Réessaie.')
      setPinLoading(false); return
    }

    if (action === 'demarrer') {
      const { error: err } = await supabase
        .from('operations')
        .update({ status: 'en_cours', started_at: new Date().toISOString() })
        .eq('id', opCible.id)
      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
    }

    if (action === 'rouvrir') {
      const { error: err } = await supabase
        .from('operations')
        .update({ status: 'en_cours', reopened: true, validated_at: null, validated_by: null })
        .eq('id', opCible.id)
      if (err) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }
      if (opEnCours) {
        await supabase.from('operations')
          .update({ status: 'a_venir', started_at: null })
          .eq('id', opEnCours.id)
      }
    }

    setPinLoading(false); fermerModal(); refresh()
  }

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
    </div>
  )

  if (error || !worksite) return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
      <p>{error ?? 'Aucun chantier actif.'}</p>
    </div>
  )

  const nbTerminees = operations.filter(o => o.status === 'terminee').length
  const progression = operations.length > 0 ? Math.round((nbTerminees / operations.length) * 100) : 0

  return (
    <div>

      {/* ── Signalements en attente (tout en haut) ── */}
      {signalements.length > 0 && (
        <div style={{ marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '0.85rem', fontWeight: 700, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertTriangle size={15} />
            {signalements.length} signalement{signalements.length > 1 ? 's' : ''} en attente
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {signalements.map(r => {
              const lc = LEVEL_CFG[r.level] ?? LEVEL_CFG[1]
              return (
                <div key={r.id} style={{ background: lc.bg, borderRadius: '0.75rem', padding: '0.85rem', border: `2px solid ${lc.border}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                    <span style={{ color: lc.color }}>
                      {r.level === 3 ? <ShieldAlert size={18} /> : r.level === 2 ? <AlertTriangle size={18} /> : <KindIcon kind={r.kind} />}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '0.95rem', color: lc.color, flex: 1 }}>
                      {KIND_LABELS[r.kind] ?? r.kind}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: lc.color, opacity: 0.8 }}>
                      {new Date(r.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  {r.article && (
                    <p style={{ margin: '0 0 0.2rem', fontSize: '0.85rem', color: lc.color }}>
                      Article : <strong>{r.article}</strong>{r.qty != null ? ` × ${r.qty}` : ''}
                    </p>
                  )}
                  {r.description && (
                    <p style={{ margin: '0 0 0.3rem', fontSize: '0.85rem', color: lc.color, lineHeight: 1.4 }}>
                      {r.description}
                    </p>
                  )}
                  <p style={{ margin: '0 0 0.6rem', fontSize: '0.78rem', color: lc.color, opacity: 0.75 }}>
                    Par {r.user_name ?? '—'}
                  </p>

                  <button
                    onClick={() => marquerTraite(r.id)}
                    disabled={handling === r.id}
                    style={{ background: '#fff', border: `1.5px solid ${lc.border}`, borderRadius: '0.55rem', padding: '0.45rem 1rem', fontSize: '0.85rem', fontWeight: 700, color: lc.color, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    {handling === r.id
                      ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
                      : <><CheckCircle size={14} /> Traité</>}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Bannière checklist manquante ── */}
      {checklistFaite === false && (
        <div style={{ marginBottom: '1rem', padding: '1rem', borderRadius: '0.75rem', background: '#fff7ed', border: '2px solid #fb923c', display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
          <AlertTriangle size={20} color="#92400e" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div style={{ flex: 1 }}>
            <p style={{ margin: '0 0 0.4rem', fontWeight: 700, fontSize: '0.9rem', color: '#92400e' }}>
              Checklist du matin non faite
            </p>
            <p style={{ margin: '0 0 0.65rem', fontSize: '0.82rem', color: '#9a3412' }}>
              Obligatoire avant de démarrer une opération.
            </p>
            <button
              className="btn btn-lg btn-full"
              style={{ background: '#ea580c', color: '#fff', border: 'none', fontWeight: 700, display: 'flex', gap: '0.5rem', justifyContent: 'center' }}
              onClick={() => setShowChecklistDebut(true)}
            >
              <ClipboardCheck size={19} />
              Faire la checklist du matin
            </button>
          </div>
        </div>
      )}

      {checklistFaite === true && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#dcfce7', borderRadius: '0.65rem', padding: '0.55rem 0.85rem', marginBottom: '1rem' }}>
          <ClipboardCheck size={16} color="#16a34a" />
          <span style={{ fontSize: '0.82rem', color: '#14532d', fontWeight: 600 }}>Checklist du matin validée</span>
        </div>
      )}

      {/* ── En-tête chantier ── */}
      <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: 'none' }}>
        <h1 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.2rem' }}>{worksite.name}</h1>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
          {worksite.client} · {worksite.location}
        </p>
        <div style={{ marginTop: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.3rem' }}>
            <span style={{ color: 'var(--color-texte-doux)' }}>{nbTerminees}/{operations.length} opérations</span>
            <span style={{ fontWeight: 700, color: 'var(--color-ydem-dark)' }}>{progression}%</span>
          </div>
          <div style={{ height: '8px', background: '#c8dff0', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progression}%`, background: 'var(--color-ydem)', borderRadius: '999px', transition: 'width 0.4s' }} />
          </div>
        </div>
      </div>

      {/* ── Opération en cours ── */}
      {opEnCours && (
        <div className="card" style={{ marginBottom: '1rem', border: '2px solid var(--color-ydem)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <Loader size={18} color="var(--color-ydem)" style={{ animation: 'spin 2s linear infinite', flexShrink: 0 }} />
            <span style={{ fontWeight: 700, fontSize: '1rem' }}>{opLabel(opEnCours)}</span>
            <span style={{ background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', borderRadius: '999px', padding: '0.1rem 0.6rem', fontSize: '0.72rem', fontWeight: 700 }}>
              En cours
            </span>
          </div>
          {opEnCours.planned_hours != null && (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
              Prévu : {opEnCours.planned_hours}h
            </p>
          )}
          <button className="btn btn-primary btn-lg btn-full" onClick={() => navigate('/chef/valider')}>
            <CheckSquare size={20} />
            Valider — {opLabel(opEnCours)}
          </button>
        </div>
      )}

      {/* ── Aucune opération en cours ── */}
      {!aUneEnCours && prochaineDemarrable && (
        <div className="card" style={{ marginBottom: '1rem', border: '2px solid #fde047', background: '#fef9c3' }}>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.9rem', color: '#713f12', fontWeight: 600 }}>
            Aucune opération en cours
          </p>
          <button
            className="btn btn-primary btn-lg btn-full"
            disabled={checklistFaite === false}
            onClick={() => checklistFaite !== false && ouvrirAction(prochaineDemarrable, 'demarrer')}
          >
            <Play size={20} />
            Démarrer — {opLabel(prochaineDemarrable)}
          </button>
          {checklistFaite === false && (
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', color: '#92400e', textAlign: 'center' }}>
              Fais d'abord la checklist du matin
            </p>
          )}
        </div>
      )}

      {/* ── Toutes terminées ── */}
      {!aUneEnCours && !prochaineDemarrable && operations.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem', background: '#dcfce7', border: '2px solid #16a34a', textAlign: 'center', padding: '1.5rem' }}>
          <CheckCircle size={32} color="#16a34a" style={{ margin: '0 auto 0.5rem' }} />
          <p style={{ margin: 0, fontWeight: 700, color: '#14532d' }}>Toutes les opérations sont terminées !</p>
        </div>
      )}

      {/* ── Récapitulatif opérations ── */}
      <h2 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Récapitulatif
      </h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {operations.map((op, i) => {
          const cfg = STATUT_CONFIG[op.status]
          return (
            <div
              key={op.id}
              style={{ padding: '0.65rem 0.9rem', background: 'var(--color-surface)', borderRadius: '0.75rem', border: `1px solid ${op.status === 'en_cours' ? 'var(--color-ydem)' : 'var(--color-bordure)'}`, opacity: op.status === 'a_venir' ? 0.55 : 1 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <div style={{ color: cfg.couleur, flexShrink: 0 }}>
                  {op.status === 'terminee'
                    ? <CheckCircle size={18} />
                    : op.status === 'en_cours'
                    ? <Loader size={18} style={{ animation: 'spin 2s linear infinite' }} />
                    : <Circle size={18} />}
                </div>
                <span style={{ fontSize: '0.85rem', flex: 1 }}>
                  <span style={{ color: 'var(--color-texte-doux)', marginRight: '0.35rem' }}>{i + 1}.</span>
                  {opLabel(op)}
                  {op.reopened && (
                    <span style={{ marginLeft: '0.4rem', fontSize: '0.7rem', color: 'var(--color-alerte-orange)', fontWeight: 600 }}>
                      (réouverture)
                    </span>
                  )}
                </span>
                <span style={{ background: cfg.bg, color: cfg.couleur, borderRadius: '999px', padding: '0.1rem 0.55rem', fontSize: '0.7rem', fontWeight: 700 }}>
                  {cfg.label}
                </span>
              </div>

              {op.status === 'terminee' && (
                <button
                  onClick={() => ouvrirAction(op, 'rouvrir')}
                  style={{ marginTop: '0.5rem', background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '0.5rem', padding: '0.3rem 0.7rem', fontSize: '0.78rem', color: 'var(--color-texte-doux)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <RotateCcw size={13} />
                  Rouvrir cette opération
                </button>
              )}
            </div>
          )
        })}
      </div>


      {/* Modal PIN */}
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

      {/* Modal checklist début de journée */}
      {showChecklistDebut && worksite && (
        <ChecklistDebutModal
          worksiteId={worksite.id}
          customDebut={
            (opEnCours?.step_checklist_debut?.length
              ? opEnCours.step_checklist_debut
              : worksiteType?.checklist_debut) ?? undefined
          }
          customDebutConfine={
            (opEnCours?.step_checklist_debut_confine?.length
              ? opEnCours.step_checklist_debut_confine
              : worksiteType?.checklist_debut_confine) ?? undefined
          }
          stepLabel={opEnCours?.custom_label ?? undefined}
          onClose={() => setShowChecklistDebut(false)}
          onDone={() => { setShowChecklistDebut(false); setChecklistFaite(true) }}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
