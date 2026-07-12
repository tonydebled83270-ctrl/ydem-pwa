import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { PHOTOS_OBLIGATOIRES, opLabel, type OperationType } from '@/types'
import { CheckSquare, AlertTriangle, CheckCircle, Circle, Loader, Plus, X, FileText, Thermometer, Wind, Droplets } from 'lucide-react'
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
  const { user, verifyPin } = useAuth()

  const [checklistOk,  setChecklistOk]  = useState(false)
  const [photosOk,     setPhotosOk]     = useState(false)
  const [photosVerifiees, setPhotosVerifiees] = useState(false)
  const [photoKey,     setPhotoKey]     = useState(0)
  const [showPin,       setShowPin]       = useState(false)
  const [pinErreur,     setPinErreur]     = useState<string | null>(null)
  const [pinLoading,    setPinLoading]    = useState(false)
  const [validationOk,  setValidationOk]  = useState(false)
  const [showPinCloture, setShowPinCloture] = useState(false)
  const [pinClotureErr,  setPinClotureErr]  = useState<string | null>(null)
  const [clotureLoading, setClotureLoading] = useState(false)
  const [clotureDone,    setClotureDone]    = useState(false)
  const [rapportFinValide, setRapportFinValide] = useState<boolean | null>(null)

  /* Conditions météo (sablage / peinture) */
  const [showConditions,    setShowConditions]    = useState(false)
  const [condTempAir,       setCondTempAir]       = useState('')
  const [condTempSupport,   setCondTempSupport]   = useState('')
  const [condHR,            setCondHR]            = useState('')
  const [condSaving,        setCondSaving]        = useState(false)
  const [condRisqueConfirme, setCondRisqueConfirme] = useState(false)

  /* Formulaire réserve */
  const [showReserve,   setShowReserve]   = useState(false)
  const [reserveTitre,  setReserveTitre]  = useState('')
  const [reserveSev,    setReserveSev]    = useState<Severite>('moyenne')
  const [reserveSaving, setReserveSaving] = useState(false)
  const [reserveOk,     setReserveOk]     = useState(false)

  const opEnCours      = operations.find(o => o.status === 'en_cours') ?? null
  const photosRequises = opEnCours ? (PHOTOS_OBLIGATOIRES[opEnCours.type as OperationType] ?? []) : []
  const suivante       = opEnCours
    ? (operations
        .filter(o => o.status === 'a_venir' && o.order > opEnCours.order)
        .sort((a, b) => a.order - b.order)[0] ?? null)
    : null

  /* Réinitialise tous les états à chaque changement d'opération */
  useEffect(() => {
    setChecklistOk(false)
    setPhotosOk(photosRequises.length === 0)
    setPhotosVerifiees(false)
    setShowPin(false)
    setPinErreur(null)
    setValidationOk(false)
    setShowConditions(false)
    setCondTempAir('')
    setCondTempSupport('')
    setCondHR('')
    setCondSaving(false)
    setCondRisqueConfirme(false)
  }, [opEnCours?.id])

  /* Rafraîchit les photos et la checklist quand le chef revient sur l'onglet */
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible') {
        refresh()
        setPhotoKey(k => k + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const peutValider = checklistOk && photosOk && (photosRequises.length === 0 || photosVerifiees)

  /* Vérifie si un rapport de fin validé existe (nécessaire avant clôture) */
  const toutesTerminees = worksite && operations.length > 0 && operations.every(o => o.status === 'terminee')
  useEffect(() => {
    if (!toutesTerminees || !worksite) return
    setRapportFinValide(null)
    supabase.from('reports').select('id').eq('worksite_id', worksite.id).eq('kind', 'fin').eq('locked', true).limit(1).maybeSingle()
      .then(({ data }) => setRapportFinValide(!!data))
  }, [toutesTerminees, worksite?.id])

  /* Opérations qui exigent la saisie des conditions météo */
  const necessiteConditions = opEnCours?.type === 'sablage' || opEnCours?.type === 'peinture'

  /* Calcul point de rosée (Magnus) */
  function dewPoint(t: number, hr: number): number {
    const a = 17.625, b = 243.04
    const alpha = Math.log(hr / 100) + (a * t) / (b + t)
    return Math.round(10 * (b * alpha) / (a - alpha)) / 10
  }

  const condTempN    = parseFloat(condTempAir)
  const condSupportN = parseFloat(condTempSupport)
  const condHRN      = parseFloat(condHR)
  const condDewPt    = !isNaN(condTempN) && !isNaN(condHRN) ? dewPoint(condTempN, condHRN) : null

  const condAlertes: string[] = []
  if (condDewPt !== null && !isNaN(condSupportN) && condSupportN <= condDewPt + 3) {
    condAlertes.push(`⚠ Risque de condensation : la surface est trop froide (${condSupportN}°C). L'application risque d'être défectueuse — attendre que la surface se réchauffe ou vérifier avec le chef qualité.`)
  }
  if (!isNaN(condHRN) && condHRN > 85) {
    condAlertes.push(`⚠ Humidité de l'air trop élevée (${condHRN}% — seuil : 85%). La peinture risque de ne pas adhérer correctement.`)
  }

  const condValide = !isNaN(condTempN) && !isNaN(condSupportN) && !isNaN(condHRN)

  /* Ouvre conditions d'abord si nécessaire, sinon PIN directement */
  function ouvrirValidation() {
    if (!peutValider) return
    setPinErreur(null)
    if (necessiteConditions) {
      setShowConditions(true)
    } else {
      setShowPin(true)
    }
  }

  /* Enregistre les conditions puis ouvre le PIN */
  async function confirmerConditions() {
    if (!opEnCours || !user || !condValide) return
    setCondSaving(true)
    const now = new Date().toISOString()
    const rows = [
      { operation_id: opEnCours.id, kind: 'temp_air',     value: condTempN,    unit: '°C',  at: now, by: user.id },
      { operation_id: opEnCours.id, kind: 'temp_support', value: condSupportN, unit: '°C',  at: now, by: user.id },
      { operation_id: opEnCours.id, kind: 'HR',           value: condHRN,      unit: '%',   at: now, by: user.id },
      ...(condDewPt !== null ? [{ operation_id: opEnCours.id, kind: 'point_rosee', value: condDewPt, unit: '°C', at: now, by: user.id }] : []),
    ]
    await supabase.from('measurements').insert(rows)
    setCondSaving(false)
    setShowConditions(false)
    setShowPin(true)
  }

  async function confirmerValidation(pin: string) {
    if (!opEnCours || !user) return
    setPinLoading(true); setPinErreur(null)

    if (!(await verifyPin(pin))) {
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
      action: `Validation — ${opLabel(opEnCours)}`, detail: { chantier: worksite?.name, worksite_id: worksite?.id, operation: opLabel(opEnCours) },
    })

    setPinLoading(false); setShowPin(false)
    setValidationOk(true)
    setTimeout(() => { setValidationOk(false); refresh() }, 1800)
  }

  async function cloturerChantier(pin: string) {
    if (!worksite || !user) return
    setClotureLoading(true); setPinClotureErr(null)
    if (!(await verifyPin(pin))) {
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
      detail: { chantier: worksite.name, worksite_id: worksite.id },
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
    const toutesTerminees2 = worksite && operations.length > 0 && operations.every(o => o.status === 'terminee')

    return (
      <div>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Valider</h1>

        {!worksite ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
            <CheckSquare size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)' }} />
            <p style={{ margin: 0, fontWeight: 500 }}>Aucun chantier actif.</p>
          </div>

        ) : toutesTerminees2 ? (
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

              {/* Rapport de fin — bloquant si non validé */}
              {rapportFinValide === false ? (
                <div className="card" style={{ marginBottom: '0.75rem', background: '#fff7ed', border: '2px solid #fb923c' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                    <AlertTriangle size={18} color="#ea580c" style={{ flexShrink: 0 }} />
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', color: '#92400e' }}>
                      Rapport de fin requis avant clôture
                    </p>
                  </div>
                  <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#c2410c' }}>
                    Génère et valide le rapport de fin dans l'onglet Rapport. La clôture sera débloquée automatiquement.
                  </p>
                  <button
                    onClick={() => navigate('/chef/rapport')}
                    style={{ padding: '0.6rem 1rem', borderRadius: '0.6rem', background: '#ea580c', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 600, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                  >
                    <FileText size={15} /> Aller au rapport
                  </button>
                </div>
              ) : rapportFinValide === true ? (
                <>
                  {/* Rapport OK — badge */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#dcfce7', border: '1px solid #86efac', borderRadius: '0.6rem', padding: '0.6rem 0.85rem', marginBottom: '0.75rem' }}>
                    <CheckCircle size={16} color="#16a34a" />
                    <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#14532d' }}>Rapport de fin validé ✓</span>
                  </div>
                  {/* Bouton clôture */}
                  <div className="card" style={{ background: '#fff7ed', border: '2px solid #fb923c' }}>
                    <p style={{ margin: '0 0 0.4rem', fontWeight: 700, fontSize: '0.95rem', color: '#92400e' }}>
                      Fermer le chantier
                    </p>
                    <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: '#c2410c' }}>
                      Cette action marque le chantier comme <strong>terminé</strong>. Il ne sera plus visible dans les listes actives. Confirme avec ton PIN.
                      <br /><strong>⚠ Cette action est irréversible.</strong>
                    </p>
                    <button
                      onClick={() => { setShowPinCloture(true); setPinClotureErr(null) }}
                      style={{ width: '100%', padding: '1rem', borderRadius: '0.75rem', background: '#ea580c', color: '#fff', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
                    >
                      <CheckSquare size={20} /> Fermer le chantier
                    </button>
                  </div>
                </>
              ) : (
                /* Chargement */
                <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
                  <Loader size={22} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
                </div>
              )}
            </div>
          )

        ) : (
          /* ── Opérations non toutes terminées → chemin vers clôture ── */
          <div>
            {/* Étapes vers la clôture */}
            <div className="card" style={{ marginBottom: '0.75rem' }}>
              <p style={{ margin: '0 0 0.85rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Chemin vers la clôture
              </p>
              {[
                {
                  done: false,
                  label: 'Terminer toutes les opérations',
                  detail: `${operations.filter(o => o.status === 'terminee').length}/${operations.length} terminée${operations.length > 1 ? 's' : ''}`,
                },
                { done: false, label: 'Générer et valider le rapport de fin', detail: 'Dans l\'onglet Rapport' },
                { done: false, label: 'Fermer le chantier avec ton PIN', detail: 'Marque définitivement le chantier comme terminé' },
              ].map((step, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', padding: i > 0 ? '0.65rem 0 0' : '0', borderTop: i > 0 ? '1px solid var(--color-bordure)' : 'none', marginTop: i > 0 ? '0.65rem' : 0 }}>
                  <div style={{ width: '1.6rem', height: '1.6rem', borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-fond)', border: '2px solid var(--color-bordure)' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>{i + 1}</span>
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-texte)' }}>{step.label}</p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Opérations restantes */}
            <div className="card">
              <p style={{ margin: '0 0 0.65rem', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Opérations
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {operations.map(op => {
                  const cfg = { terminee: { bg: '#dcfce7', color: '#16a34a', label: 'Terminée' }, en_cours: { bg: '#e8f4fc', color: 'var(--color-ydem-dark)', label: 'En cours' }, a_venir: { bg: 'var(--color-fond)', color: 'var(--color-texte-doux)', label: 'À venir' } }
                  const s = cfg[op.status as keyof typeof cfg] ?? cfg.a_venir
                  return (
                    <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.55rem 0.75rem', borderRadius: '0.5rem', background: s.bg }}>
                      {op.status === 'terminee' ? <CheckCircle size={15} color="#16a34a" style={{ flexShrink: 0 }} /> : <Circle size={15} color={s.color} style={{ flexShrink: 0 }} />}
                      <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 600, color: 'var(--color-texte)' }}>{opLabel(op)}</span>
                      <span style={{ fontSize: '0.7rem', fontWeight: 700, color: s.color }}>{s.label}</span>
                    </div>
                  )
                })}
              </div>
              <p style={{ margin: '0.85rem 0 0', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                Lance ou valide les opérations depuis l'onglet <strong>Le chantier</strong>.
              </p>
            </div>
          </div>
        )}

        {/* Modal PIN clôture */}
        {showPinCloture && (
          <PinModal
            titre="Fermer le chantier"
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
          <div className="card" style={{ marginBottom: photosOk ? '0.5rem' : '1rem' }}>
            <PhotosSection
              key={photoKey}
              operationId={opEnCours.id}
              worksiteId={worksite.id}
              operationType={opEnCours.type as OperationType}
              onPhotosComplete={setPhotosOk}
            />
          </div>
          {photosOk && (
            <button
              onClick={() => setPhotosVerifiees(v => !v)}
              style={{
                display: 'flex', alignItems: 'center', gap: '0.65rem',
                width: '100%', background: photosVerifiees ? '#f0fdf4' : '#fff',
                border: `1.5px solid ${photosVerifiees ? '#86efac' : 'var(--color-bordure)'}`,
                borderRadius: '0.65rem', padding: '0.75rem 1rem',
                cursor: 'pointer', textAlign: 'left', marginBottom: '1rem',
              }}
            >
              <div style={{
                width: '20px', height: '20px', borderRadius: '4px', flexShrink: 0,
                border: `2px solid ${photosVerifiees ? '#16a34a' : '#d1d5db'}`,
                background: photosVerifiees ? '#16a34a' : '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {photosVerifiees && <span style={{ color: '#fff', fontSize: '13px', lineHeight: 1 }}>✓</span>}
              </div>
              <span style={{ fontSize: '0.88rem', fontWeight: 600, color: photosVerifiees ? '#14532d' : 'var(--color-texte)' }}>
                J'ai ouvert et vérifié chaque photo obligatoire
              </span>
            </button>
          )}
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
        onClick={ouvrirValidation}
      >
        <CheckSquare size={20} />
        Valider — {opLabel(opEnCours)}
      </button>

      {/* Modal conditions météo */}
      {showConditions && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
          onClick={e => { if (e.target === e.currentTarget) setShowConditions(false) }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: '480px', borderRadius: '1rem 1rem 0 0', padding: '1.25rem 1.25rem 2rem' }}>
            {/* En-tête */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Wind size={18} color="var(--color-ydem)" />
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>Conditions météo</span>
              </div>
              <button onClick={() => setShowConditions(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0 }}>
                <X size={20} color="var(--color-texte-doux)" />
              </button>
            </div>

            <p style={{ margin: '0 0 1rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)', lineHeight: 1.5 }}>
              Renseigne les conditions au moment de la validation. Les valeurs sont enregistrées dans le rapport.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {/* Temp air */}
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>
                  <Thermometer size={14} color="var(--color-texte-doux)" /> Température de l'air (°C)
                </label>
                <input type="number" step="0.5" value={condTempAir} onChange={e => setCondTempAir(e.target.value)}
                  placeholder="ex : 18"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.75rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '1rem', fontFamily: 'inherit' }} />
              </div>

              {/* Temp support */}
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>
                  <Thermometer size={14} color="#f59e0b" /> Température du support (°C)
                </label>
                <input type="number" step="0.5" value={condTempSupport} onChange={e => setCondTempSupport(e.target.value)}
                  placeholder="ex : 22"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.75rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '1rem', fontFamily: 'inherit' }} />
              </div>

              {/* Humidité */}
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>
                  <Droplets size={14} color="#3b82f6" /> Humidité relative (%)
                </label>
                <input type="number" min="0" max="100" step="1" value={condHR} onChange={e => setCondHR(e.target.value)}
                  placeholder="ex : 65"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.75rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '1rem', fontFamily: 'inherit' }} />
              </div>

              {/* Point de rosée calculé */}
              {condDewPt !== null && (
                <div style={{ background: '#f8fafc', border: '1px solid var(--color-bordure)', borderRadius: '0.5rem', padding: '0.6rem 0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>Température de rosée (calculée)</span>
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-texte)', fontFamily: 'monospace' }}>{condDewPt}°C</span>
                </div>
              )}

              {/* Alertes */}
              {condAlertes.length > 0 && (
                <div style={{ background: '#fff7ed', border: '1.5px solid #fb923c', borderRadius: '0.6rem', padding: '0.65rem 0.85rem' }}>
                  {condAlertes.map((a, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem', fontSize: '0.8rem', color: '#92400e', ...(i > 0 ? { marginTop: '0.35rem' } : {}) }}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                      <span>{a}</span>
                    </div>
                  ))}
                  <button
                    onClick={() => setCondRisqueConfirme(v => !v)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.6rem',
                      background: 'none', border: 'none', cursor: 'pointer',
                      padding: '0.6rem 0 0', textAlign: 'left', width: '100%',
                    }}
                  >
                    <div style={{
                      width: '18px', height: '18px', borderRadius: '4px', flexShrink: 0,
                      border: `2px solid ${condRisqueConfirme ? '#ea580c' : '#d1d5db'}`,
                      background: condRisqueConfirme ? '#ea580c' : '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      {condRisqueConfirme && <span style={{ color: '#fff', fontSize: '11px', lineHeight: 1 }}>✓</span>}
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#9a3412' }}>
                      J'ai vérifié les conditions sur site et je confirme malgré le risque signalé
                    </span>
                  </button>
                </div>
              )}

              {/* Bouton continuer */}
              {(() => {
                const ok = condValide && (condAlertes.length === 0 || condRisqueConfirme)
                return (
                  <button onClick={confirmerConditions} disabled={!ok || condSaving}
                    style={{ background: ok ? 'var(--color-ydem)' : '#9ca3af', color: '#fff', border: 'none', borderRadius: '0.65rem', padding: '0.85rem', fontSize: '0.95rem', fontWeight: 700, cursor: ok ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}>
                    {condSaving
                      ? <><Loader size={17} style={{ animation: 'spin 1s linear infinite' }} /> Enregistrement…</>
                      : <><CheckSquare size={17} /> Continuer → PIN</>
                    }
                  </button>
                )
              })()}
            </div>
          </div>
        </div>
      )}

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
