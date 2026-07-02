import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { PHOTOS_OBLIGATOIRES, opLabel, type OperationType } from '@/types'
import { CheckSquare, AlertTriangle, CheckCircle, Loader, Plus, X, FileText } from 'lucide-react'
import ChecklistFinWidget from '@/components/ChecklistFinWidget'
import PhotosSection from '@/components/PhotosSection'
import PinModal from '@/components/PinModal'

type Severite = 'faible' | 'moyenne' | 'critique'

const SEV_STYLE: Record<Severite, { bg: string; color: string; border: string }> = {
  faible:   { bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  moyenne:  { bg: '#fef9c3', color: '#92400e', border: '#fde047' },
  critique: { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5' },
}

export default function ValiderPage() {
  const navigate = useNavigate()
  const { worksite, operations, loading, refresh } = useWorksite()
  const { user } = useAuth()

  const [checklistOk, setChecklistOk] = useState(false)
  const [photosOk,    setPhotosOk]    = useState(false)
  const [showPin,       setShowPin]       = useState(false)
  const [pinErreur,     setPinErreur]     = useState<string | null>(null)
  const [pinLoading,    setPinLoading]    = useState(false)
  const [validationOk,  setValidationOk]  = useState(false)
  const [showPinCloture, setShowPinCloture] = useState(false)
  const [pinClotureErr,  setPinClotureErr]  = useState<string | null>(null)
  const [clotureLoading, setClotureLoading] = useState(false)
  const [clotureDone,    setClotureDone]    = useState(false)

  /* Formulaire réserve */
  const [showReserve,   setShowReserve]   = useState(false)
  const [reserveTitre,  setReserveTitre]  = useState('')
  const [reserveSev,    setReserveSev]    = useState<Severite>('moyenne')
  const [reserveSaving, setReserveSaving] = useState(false)
  const [reserveOk,     setReserveOk]     = useState(false)

  const opEnCours      = operations.find(o => o.status === 'en_cours') ?? null
  const photosRequises = opEnCours ? (PHOTOS_OBLIGATOIRES[opEnCours.type as OperationType] ?? []) : []
  const suivante       = opEnCours ? (operations.find(o => o.order === opEnCours.order + 1 && o.status === 'a_venir') ?? null) : null

  /* Si l'opération n'a pas de photos obligatoires, les photos sont toujours OK */
  useEffect(() => {
    if (photosRequises.length === 0) setPhotosOk(true)
  }, [opEnCours?.type])

  const peutValider = checklistOk && photosOk

  async function confirmerValidation(pin: string) {
    if (!opEnCours || !user) return
    setPinLoading(true); setPinErreur(null)

    if (pin !== user.pin) {
      setPinErreur('PIN incorrect. Réessaie.')
      setPinLoading(false); return
    }

    /* 1. Marque l'opération comme terminée */
    const now = new Date().toISOString()
    const { error } = await supabase
      .from('operations')
      .update({ status: 'terminee', validated_at: now, validated_by: user.id })
      .eq('id', opEnCours.id)

    if (error) { setPinErreur('Erreur. Réessaie.'); setPinLoading(false); return }

    /* 2. Démarre automatiquement la suivante si elle existe */
    if (suivante?.status === 'a_venir') {
      await supabase
        .from('operations')
        .update({ status: 'en_cours', started_at: now })
        .eq('id', suivante.id)
    }

    /* 3. Journal */
    void supabase.from('journal').insert({
      type: 'operation_validate', author: user.id, role: user.role, at: now,
      action: `Validation — ${opLabel(opEnCours)}`, detail: { chantier: worksite?.name, operation: opLabel(opEnCours) },
    })

    setPinLoading(false); setShowPin(false)
    setValidationOk(true)
    setTimeout(() => { setValidationOk(false); refresh() }, 1800)
  }

  async function cloturerChantier(pin: string) {
    if (!worksite || !user) return
    setClotureLoading(true); setPinClotureErr(null)
    if (pin !== user.pin) {
      setPinClotureErr('PIN incorrect.')
      setClotureLoading(false); return
    }
    const { error } = await supabase
      .from('worksites')
      .update({ status: 'termine' })
      .eq('id', worksite.id)
    setClotureLoading(false)
    if (error) { setPinClotureErr('Erreur. Réessaie.'); return }
    setShowPinCloture(false)
    setClotureDone(true)
    void supabase.from('journal').insert({
      type: 'cloture_chantier', author: user.id, role: user.role, at: new Date().toISOString(),
      action: `Clôture — ${worksite.name}`,
    })
    refresh()
  }

  async function creerReserve() {
    if (!worksite || !user || !reserveTitre.trim()) return
    setReserveSaving(true)
    const { error } = await supabase.from('reserves').insert({
      worksite_id: worksite.id,
      title:       reserveTitre.trim(),
      severity:    reserveSev,
      created_by:  user.id,
    })
    setReserveSaving(false)
    if (!error) {
      setReserveOk(true)
      setReserveTitre('')
      setTimeout(() => { setReserveOk(false); setShowReserve(false) }, 3000)
    }
  }

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem', color: 'var(--color-texte-doux)' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite' }} />
    </div>
  )

  if (!worksite || !opEnCours) {
    const toutesTerminees = worksite && operations.length > 0 && operations.every(o => o.status === 'terminee')

    return (
      <div>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Valider</h1>

        {!worksite ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
            <CheckSquare size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
            <p style={{ margin: 0, fontWeight: 500 }}>Aucun chantier actif.</p>
          </div>

        ) : toutesTerminees ? (
          /* ── Toutes les opérations terminées → clôture possible ── */
          clotureDone ? (
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', background: '#dcfce7', border: '2px solid #16a34a' }}>
              <CheckCircle size={44} color="#16a34a" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
              <p style={{ margin: 0, fontWeight: 700, fontSize: '1.1rem', color: '#14532d' }}>Chantier clôturé</p>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem', color: '#166534' }}>
                Le chantier a été marqué comme terminé.
              </p>
            </div>
          ) : (
            <div>
              {/* Récap opérations */}
              <div className="card" style={{ marginBottom: '1rem', background: '#dcfce7', border: '2px solid #16a34a' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
                  <CheckCircle size={22} color="#16a34a" />
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem', color: '#14532d' }}>
                    Toutes les opérations sont terminées
                  </p>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {operations.map(op => (
                    <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: '#166534' }}>
                      <CheckCircle size={14} color="#16a34a" style={{ flexShrink: 0 }} />
                      {opLabel(op)}
                    </div>
                  ))}
                </div>
              </div>

              {/* Rappel rapport de fin */}
              <div className="card" style={{ marginBottom: '0.75rem', background: '#eff6ff', border: '1.5px solid #93c5fd' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                  <FileText size={18} color="#1d4ed8" style={{ flexShrink: 0 }} />
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#1e40af' }}>
                    Rapport de fin de chantier
                  </p>
                </div>
                <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#1e40af' }}>
                  Génère et valide le rapport de fin <strong>avant</strong> de clôturer. Il ne pourra plus être généré une fois le chantier fermé.
                </p>
                <button
                  onClick={() => navigate('/chef/rapport')}
                  style={{ padding: '0.6rem 1rem', borderRadius: '0.6rem', background: '#1d4ed8', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <FileText size={15} /> Aller au rapport
                </button>
              </div>

              {/* Bouton clôture */}
              <div className="card" style={{ background: '#fff7ed', border: '2px solid #fb923c' }}>
                <p style={{ margin: '0 0 0.4rem', fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                  Clôturer le chantier
                </p>
                <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: '#c2410c' }}>
                  Cette action marque le chantier comme <strong>terminé</strong>. Il ne sera plus visible dans les listes actives. Confirme avec ton PIN.
                  <br /><strong>⚠ Cette action est irréversible.</strong>
                </p>
                <button
                  onClick={() => { setShowPinCloture(true); setPinClotureErr(null) }}
                  style={{ width: '100%', padding: '1rem', borderRadius: '0.75rem', background: '#ea580c', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                >
                  <CheckSquare size={20} /> Clôturer le chantier
                </button>
              </div>
            </div>
          )

        ) : (
          /* ── Opérations en cours mais aucune "en_cours" (a_venir restantes) ── */
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
            <CheckSquare size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
            <p style={{ margin: 0, fontWeight: 500 }}>Aucune opération en cours à valider.</p>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem' }}>
              Lance une opération depuis l'onglet « Le chantier ».
            </p>
          </div>
        )}

        {/* Modal PIN clôture */}
        {showPinCloture && (
          <PinModal
            titre="Clôturer le chantier"
            description={worksite?.name}
            loading={clotureLoading}
            erreur={pinClotureErr}
            onConfirm={cloturerChantier}
            onCancel={() => setShowPinCloture(false)}
          />
        )}
      </div>
    )
  }

  if (validationOk) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60svh', gap: '1rem' }}>
      <CheckCircle size={60} color="#16a34a" />
      <p style={{ fontWeight: 700, fontSize: '1.2rem', color: '#14532d', margin: 0 }}>Opération validée ✓</p>
      <p style={{ fontSize: '0.9rem', color: 'var(--color-texte-doux)', margin: 0, textAlign: 'center' }}>
        {suivante ? `« ${opLabel(suivante)} » démarre maintenant.` : 'Toutes les opérations sont terminées.'}
      </p>
    </div>
  )

  return (
    <div>
      {/* En-tête */}
      <div className="card" style={{ marginBottom: '1rem', background: 'var(--color-ydem-light)', border: '2px solid var(--color-ydem)' }}>
        <p style={{ margin: '0 0 0.2rem', fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-ydem-dark)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Validation — opération en cours
        </p>
        <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{opLabel(opEnCours)}</p>
      </div>

      {/* 1. Checklist qualité de fin d'opération */}
      <h2 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
        Checklist qualité
      </h2>
      <div className="card" style={{ marginBottom: '1rem' }}>
        <ChecklistFinWidget
          operationId={opEnCours.id}
          operationType={opEnCours.type}
          customChecklist={opEnCours.step_checklist ?? undefined}
          isChef={true}
          onChecklistComplete={setChecklistOk}
        />
      </div>

      {/* 2. Photos obligatoires (sablage, peinture, repli) */}
      {photosRequises.length > 0 && (
        <>
          <h2 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.5rem' }}>
            Photos obligatoires
          </h2>
          <div className="card" style={{ marginBottom: '1rem' }}>
            <PhotosSection
              operationId={opEnCours.id}
              worksiteId={worksite.id}
              operationType={opEnCours.type as OperationType}
              onPhotosComplete={setPhotosOk}
            />
          </div>
        </>
      )}

      {/* 3. Signaler une réserve qualité */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        {!showReserve ? (
          <button
            onClick={() => setShowReserve(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'var(--color-texte-doux)', fontSize: '0.88rem' }}
          >
            <Plus size={18} />
            Signaler une réserve qualité
          </button>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem' }}>Nouvelle réserve</p>
              <button onClick={() => setShowReserve(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}>
                <X size={18} />
              </button>
            </div>

            <input
              className="input"
              placeholder="Description de la réserve…"
              value={reserveTitre}
              onChange={e => setReserveTitre(e.target.value)}
            />

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              {(['faible', 'moyenne', 'critique'] as Severite[]).map(sev => {
                const s = SEV_STYLE[sev]
                const active = reserveSev === sev
                return (
                  <button
                    key={sev}
                    onClick={() => setReserveSev(sev)}
                    style={{
                      flex: 1, padding: '0.5rem', borderRadius: '0.5rem',
                      border: `2px solid ${active ? s.border : 'var(--color-bordure)'}`,
                      background: active ? s.bg : 'var(--color-fond)',
                      color: active ? s.color : 'var(--color-texte-doux)',
                      fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize',
                    }}
                  >
                    {sev}
                  </button>
                )
              })}
            </div>

            <button
              className="btn btn-primary btn-lg btn-full"
              onClick={creerReserve}
              disabled={!reserveTitre.trim() || reserveSaving}
            >
              {reserveOk
                ? <><CheckCircle size={18} /> Réserve enregistrée</>
                : reserveSaving
                ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                : 'Enregistrer la réserve'}
            </button>
          </div>
        )}
      </div>

      {/* 4. Blocages en cours */}
      {!peutValider && (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', background: '#fef9c3', borderRadius: '0.75rem', padding: '0.75rem', marginBottom: '1rem' }}>
          <AlertTriangle size={18} color="#92400e" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <div style={{ fontSize: '0.82rem', color: '#92400e', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            {!checklistOk && <span>Checklist qualité incomplète — cocher tous les points bloquants</span>}
            {!photosOk && photosRequises.length > 0 && <span>Photos obligatoires manquantes</span>}
          </div>
        </div>
      )}

      {/* 5. Bouton de validation finale */}
      <button
        className="btn btn-lg btn-full"
        style={{ background: peutValider ? 'var(--color-ydem)' : '#9ca3af', color: '#fff', cursor: peutValider ? 'pointer' : 'not-allowed' }}
        onClick={() => { if (peutValider) { setPinErreur(null); setShowPin(true) } }}
      >
        <CheckSquare size={20} />
        Valider — {opLabel(opEnCours)}
      </button>

      {showPin && (
        <PinModal
          titre={`Valider — ${opLabel(opEnCours)}`}
          description={suivante
            ? `Saisis ton PIN pour confirmer. Étape suivante : « ${opLabel(suivante)} » démarrera automatiquement.`
            : 'Saisis ton PIN pour confirmer. C\'est la dernière opération.'}
          onConfirm={confirmerValidation}
          onCancel={() => setShowPin(false)}
          erreur={pinErreur}
          loading={pinLoading}
        />
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
