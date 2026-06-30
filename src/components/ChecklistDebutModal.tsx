import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { ChecklistTemplate, ChecklistItem, StepChecklistItem } from '@/types'
import { CheckSquare, Square, AlertTriangle, Loader, X, Sun, AlertOctagon } from 'lucide-react'

const ID_STANDARD = 'cccccccc-0000-0000-0000-000000000001'
const ID_CONFINE  = 'cccccccc-0000-0000-0000-000000000002'

interface Props {
  worksiteId: string
  onClose: () => void
  onDone:  () => void
  customDebut?:        StepChecklistItem[]
  customDebutConfine?: StepChecklistItem[]
  stepLabel?: string   // nom de l'étape en cours (ex : "Sablage HP") si checklist par étape
}

type Etape = 'choix' | 'checklist'

export default function ChecklistDebutModal({
  worksiteId, onClose, onDone, customDebut, customDebutConfine, stepLabel,
}: Props) {
  const { user } = useAuth()
  const [etape,    setEtape]    = useState<Etape>('choix')
  const [confine,  setConfine]  = useState(false)
  const [lastType, setLastType] = useState<string | null>(() => {
    try { return localStorage.getItem('ydem-checklist-type') } catch { return null }
  })
  const [template, setTemplate] = useState<ChecklistTemplate | null>(null)
  const [items,    setItems]    = useState<ChecklistItem[]>([])
  const [checked,  setChecked]  = useState<Record<string, boolean>>({})
  const [loading,  setLoading]  = useState(false)
  const [saving,   setSaving]   = useState(false)
  const [erreur,   setErreur]   = useState('')

  /* Détermine si le type de chantier a une checklist personnalisée pour ce mode */
  const hasCustomStd     = Array.isArray(customDebut)        && customDebut.length > 0
  const hasCustomConfine = Array.isArray(customDebutConfine) && customDebutConfine.length > 0

  useEffect(() => {
    if (etape !== 'checklist') return

    const customItems = confine
      ? (hasCustomConfine ? customDebutConfine! : null)
      : (hasCustomStd     ? customDebut!        : null)

    if (customItems) {
      /* Mode custom : items viennent directement du type de chantier */
      const init: Record<string, boolean> = {}
      customItems.forEach(i => { init[i.id] = false })
      setItems(customItems as ChecklistItem[])
      setChecked(init)
      setTemplate(null)
      return
    }

    /* Mode standard : charge le template depuis la base */
    setLoading(true)
    const id = confine ? ID_CONFINE : ID_STANDARD
    supabase
      .from('checklist_templates')
      .select('*')
      .eq('id', id)
      .single()
      .then(({ data }) => {
        if (data) {
          setTemplate(data as ChecklistTemplate)
          const tplItems = data.items as ChecklistItem[]
          setItems(tplItems)
          const init: Record<string, boolean> = {}
          tplItems.forEach(i => { init[i.id] = false })
          setChecked(init)
        }
        setLoading(false)
      })
  }, [etape, confine])

  function toggle(id: string) {
    setChecked(c => ({ ...c, [id]: !c[id] }))
  }

  const nbBloquants = items.filter(i => i.bloquant).length
  const nbOk        = items.filter(i => i.bloquant && checked[i.id]).length
  const peutValider = nbBloquants === 0 || nbOk === nbBloquants

  async function valider() {
    if (!user) return
    setSaving(true); setErreur('')
    const today = new Date().toISOString().split('T')[0]

    const payload: Record<string, unknown> = {
      worksite_id:   worksiteId,
      date:          today,
      checked_items: checked,
      checked_by:    user.id,
    }

    if (template) {
      /* Template standard → on référence le template_id */
      payload.template_id = template.id
    } else {
      /* Checklist custom → template_id nullable (migration requise) */
      payload.template_id = null
    }

    const { error } = await supabase.from('checklist_instances').insert(payload)
    setSaving(false)
    if (error) { setErreur("Impossible d'enregistrer. Réessaie."); return }
    onDone()
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end' }}>
      <div style={{
        background: 'var(--color-surface)', width: '100%',
        borderRadius: '1.25rem 1.25rem 0 0', padding: '1.5rem 1.5rem 2.5rem',
        maxHeight: '90vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1rem',
      }}>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Checklist</p>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>Début de journée</h2>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}>
            <X size={22} />
          </button>
        </div>

        {/* Étape 1 : choix standard / confiné */}
        {etape === 'choix' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--color-texte-doux)' }}>
              Type d'intervention aujourd'hui :
            </p>
            <button
              className="btn btn-lg btn-full"
              style={{ background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', border: '2px solid var(--color-ydem)', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.6rem', justifyContent: 'center' }}
              onClick={() => { try { localStorage.setItem('ydem-checklist-type', 'standard') } catch {} ; setLastType('standard'); setConfine(false); setEtape('checklist') }}
            >
              <Sun size={20} /> Standard
              {lastType === 'standard' && <span style={{ fontSize: '0.7rem', fontWeight: 600, background: 'var(--color-ydem)', color: '#fff', borderRadius: '999px', padding: '0.05rem 0.5rem' }}>dernière fois</span>}
              {hasCustomStd && <span style={{ fontSize: '0.72rem', fontWeight: 400, opacity: 0.7 }}>(checklist personnalisée)</span>}
            </button>
            <button
              className="btn btn-lg btn-full"
              style={{ background: '#fff7ed', color: '#92400e', border: '2px solid #fb923c', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.6rem', justifyContent: 'center' }}
              onClick={() => { try { localStorage.setItem('ydem-checklist-type', 'confine') } catch {} ; setLastType('confine'); setConfine(true); setEtape('checklist') }}
            >
              <AlertOctagon size={20} /> Espace confiné
              {lastType === 'confine' && <span style={{ fontSize: '0.7rem', fontWeight: 600, background: '#92400e', color: '#fff', borderRadius: '999px', padding: '0.05rem 0.5rem' }}>dernière fois</span>}
              {hasCustomConfine && <span style={{ fontSize: '0.72rem', fontWeight: 400, opacity: 0.7 }}>(checklist personnalisée)</span>}
            </button>
          </div>
        )}

        {/* Étape 2 : checklist */}
        {etape === 'checklist' && (
          <>
            {loading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                <Loader size={24} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
              </div>
            ) : items.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ background: '#fef9c3', border: '1px solid #fde047', borderRadius: '0.65rem', padding: '0.75rem', fontSize: '0.85rem', color: '#713f12', lineHeight: 1.5 }}>
                  Aucune checklist configurée pour ce type d'intervention. Tu peux démarrer — le chef peut mettre à jour la configuration.
                </div>
                <button
                  className="btn btn-primary btn-lg btn-full"
                  onClick={valider}
                  disabled={saving}
                >
                  {saving
                    ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                    : 'Continuer sans checklist'}
                </button>
              </div>
            ) : (
              <>
                {confine && (
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', background: '#fff7ed', borderRadius: '0.65rem', padding: '0.65rem', border: '1px solid #fb923c' }}>
                    <AlertTriangle size={18} color="#92400e" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.82rem', color: '#92400e', fontWeight: 600 }}>
                      Espace confiné — vérifications renforcées obligatoires
                    </span>
                  </div>
                )}

                {/* Badge checklist personnalisée */}
                {((confine && hasCustomConfine) || (!confine && hasCustomStd)) && (
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', background: 'var(--color-ydem-light)', borderRadius: '0.55rem', padding: '0.45rem 0.75rem', border: '1px solid var(--color-ydem)' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-ydem-dark)', fontWeight: 600 }}>
                      {stepLabel
                        ? `Checklist spécifique à l'étape « ${stepLabel} »`
                        : 'Checklist personnalisée pour ce type de chantier'}
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {items.map(item => (
                    <button
                      key={item.id}
                      onClick={() => toggle(item.id)}
                      style={{
                        display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
                        background: checked[item.id] ? '#f0fdf4' : 'var(--color-fond)',
                        border: `1.5px solid ${checked[item.id] ? '#86efac' : item.bloquant ? '#fca5a5' : 'var(--color-bordure)'}`,
                        borderRadius: '0.65rem', padding: '0.75rem 0.9rem',
                        cursor: 'pointer', textAlign: 'left', width: '100%',
                      }}
                    >
                      <div style={{ flexShrink: 0, marginTop: '0.1rem', color: checked[item.id] ? '#16a34a' : item.bloquant ? '#dc2626' : 'var(--color-texte-doux)' }}>
                        {checked[item.id] ? <CheckSquare size={20} /> : <Square size={20} />}
                      </div>
                      <div style={{ flex: 1 }}>
                        <span style={{ fontSize: '0.9rem' }}>{item.label}</span>
                        {item.bloquant && !checked[item.id] && (
                          <span style={{ display: 'block', fontSize: '0.7rem', color: '#dc2626', fontWeight: 700, marginTop: '0.1rem' }}>BLOQUANT</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-fond)', borderRadius: '0.65rem', padding: '0.6rem 0.85rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>Points bloquants cochés</span>
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: nbOk === nbBloquants ? '#16a34a' : '#dc2626' }}>
                    {nbOk} / {nbBloquants}
                  </span>
                </div>

                {erreur && <p style={{ margin: 0, color: 'var(--color-alerte-rouge)', fontSize: '0.85rem' }}>{erreur}</p>}

                <button
                  className="btn btn-primary btn-lg btn-full"
                  onClick={valider}
                  disabled={!peutValider || saving}
                >
                  {saving
                    ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                    : peutValider
                    ? 'Valider la checklist du matin'
                    : `${nbBloquants - nbOk} point(s) bloquant(s) restant(s)`}
                </button>
              </>
            )}
          </>
        )}
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
