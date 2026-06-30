import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { ChecklistTemplate, ChecklistInstance, ChecklistItem, OperationType, StepChecklistItem } from '@/types'
import { CheckSquare, Square, CheckCircle, Loader } from 'lucide-react'

/* UUIDs des templates de fin d'opération — doivent correspondre au seed.sql section 5 */
const TEMPLATE_IDS: Partial<Record<OperationType, string>> = {
  installation: 'cccccccc-0000-0000-0000-000000000003',
  protection:   'cccccccc-0000-0000-0000-000000000004',
  sablage:      'cccccccc-0000-0000-0000-000000000005',
  rincage:      'cccccccc-0000-0000-0000-000000000006',
  peinture:     'cccccccc-0000-0000-0000-000000000007',
  repli:        'cccccccc-0000-0000-0000-000000000008',
}

interface Props {
  operationId:          string
  operationType:        OperationType | string
  /* Checklist embarquée pour les étapes personnalisées (types de chantier custom) */
  customChecklist?:     StepChecklistItem[]
  /* isChef=true : le chef peut modifier et valide la vérification */
  isChef?:              boolean
  onChecklistComplete?: (ok: boolean) => void
}

export default function ChecklistFinWidget({
  operationId, operationType, customChecklist, isChef = false, onChecklistComplete,
}: Props) {
  const { user } = useAuth()
  const [template, setTemplate] = useState<ChecklistTemplate | null>(null)
  const [instance, setInstance] = useState<ChecklistInstance | null>(null)
  const [checked,  setChecked]  = useState<Record<string, boolean>>({})
  const [loading,  setLoading]  = useState(true)
  const [saving,   setSaving]   = useState(false)
  const [saved,    setSaved]    = useState(false)
  const [erreur,   setErreur]   = useState('')

  /* Mode custom : checklist embarquée sur l'opération */
  const isCustomMode = Array.isArray(customChecklist) && customChecklist.length > 0

  const templateId = isCustomMode ? undefined : TEMPLATE_IDS[operationType as OperationType]

  const load = useCallback(async () => {
    /* Mode custom : items viennent de la prop, on charge juste l'instance */
    if (isCustomMode) {
      setLoading(true)
      const { data: inst } = await supabase
        .from('checklist_instances')
        .select('*')
        .eq('operation_id', operationId)
        .maybeSingle()
      if (inst) {
        setInstance(inst as ChecklistInstance)
        setChecked(inst.checked_items as Record<string, boolean>)
      } else {
        const init: Record<string, boolean> = {}
        customChecklist!.forEach(i => { init[i.id] = false })
        setChecked(init)
      }
      setLoading(false)
      return
    }

    if (!templateId) { setLoading(false); return }
    setLoading(true)
    const [{ data: tpl }, { data: inst }] = await Promise.all([
      supabase.from('checklist_templates').select('*').eq('id', templateId).single(),
      supabase.from('checklist_instances').select('*').eq('operation_id', operationId).maybeSingle(),
    ])
    if (tpl) setTemplate(tpl as ChecklistTemplate)
    if (inst) {
      setInstance(inst as ChecklistInstance)
      setChecked(inst.checked_items as Record<string, boolean>)
    } else if (tpl) {
      const init: Record<string, boolean> = {}
      ;(tpl.items as ChecklistItem[]).forEach(i => { init[i.id] = false })
      setChecked(init)
    }
    setLoading(false)
  }, [operationId, templateId, isCustomMode])

  useEffect(() => { load() }, [load])

  const items       = isCustomMode ? (customChecklist as ChecklistItem[]) : (template ? (template.items as ChecklistItem[]) : [])
  const nbBloquants = items.filter(i => i.bloquant).length
  const nbOk        = items.filter(i => i.bloquant && checked[i.id]).length

  /*
   * Règle : si pas de template (opération sans checklist configurée) ou
   * si aucun item bloquant → la checklist ne bloque pas la validation.
   * Pendant le chargement on reste à false pour ne pas débloquer trop tôt.
   */
  const tousOk = !loading && (
    isCustomMode
      ? nbBloquants === 0 || nbOk === nbBloquants   // mode custom : items embarqués
      : !template
      ? true                                         // pas de template standard → rien à vérifier
      : nbBloquants === 0 || nbOk === nbBloquants    // template standard
  )

  /* Informe le parent dès que l'état change */
  useEffect(() => { onChecklistComplete?.(tousOk) }, [tousOk])

  /* Lecture seule si le chef a déjà vérifié ET qu'on est côté opérateur */
  const readOnly = !!instance?.verified_by_chef && !isChef

  function toggle(id: string) {
    if (readOnly) return
    setChecked(c => ({ ...c, [id]: !c[id] }))
    setSaved(false)
  }

  async function enregistrer() {
    if (!user) return
    if (!isCustomMode && !templateId) return
    setSaving(true); setErreur('')

    if (instance) {
      const patch: Record<string, unknown> = { checked_items: checked }
      if (isChef) patch.verified_by_chef = user.id
      const { error } = await supabase.from('checklist_instances').update(patch).eq('id', instance.id)
      if (error) { setErreur("Erreur d'enregistrement."); setSaving(false); return }
    } else {
      const { data, error } = await supabase.from('checklist_instances')
        .insert({
          operation_id:  operationId,
          template_id:   templateId ?? null,
          checked_items: checked,
          checked_by:    user.id,
          ...(isChef ? { verified_by_chef: user.id } : {}),
        })
        .select().single()
      if (error) { setErreur("Erreur d'enregistrement."); setSaving(false); return }
      setInstance(data as ChecklistInstance)
    }

    setSaving(false); setSaved(true)
    await load()
  }

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '1.5rem' }}>
      <Loader size={22} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  if (!isCustomMode && !template) return (
    <div style={{ padding: '0.75rem', background: '#fef9c3', borderRadius: '0.65rem', fontSize: '0.85rem', color: '#713f12' }}>
      Aucune checklist configurée pour cette opération. Contacte ton responsable.
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      {instance?.verified_by_chef && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#dcfce7', borderRadius: '0.65rem', padding: '0.55rem 0.75rem' }}>
          <CheckCircle size={15} color="#16a34a" />
          <span style={{ fontSize: '0.8rem', color: '#14532d', fontWeight: 600 }}>Checklist vérifiée par le chef</span>
        </div>
      )}

      {items.map(item => (
        <button
          key={item.id}
          onClick={() => toggle(item.id)}
          disabled={readOnly}
          style={{
            display: 'flex', alignItems: 'flex-start', gap: '0.75rem',
            background: checked[item.id] ? '#f0fdf4' : 'var(--color-fond)',
            border: `1.5px solid ${checked[item.id] ? '#86efac' : item.bloquant && !checked[item.id] ? '#fca5a5' : 'var(--color-bordure)'}`,
            borderRadius: '0.65rem', padding: '0.65rem 0.75rem',
            cursor: readOnly ? 'default' : 'pointer', textAlign: 'left', width: '100%',
            opacity: readOnly ? 0.75 : 1,
          }}
        >
          <div style={{ flexShrink: 0, marginTop: '0.1rem', color: checked[item.id] ? '#16a34a' : item.bloquant ? '#dc2626' : 'var(--color-texte-doux)' }}>
            {checked[item.id] ? <CheckSquare size={18} /> : <Square size={18} />}
          </div>
          <div style={{ flex: 1 }}>
            <span style={{ fontSize: '0.85rem' }}>{item.label}</span>
            {item.bloquant && !checked[item.id] && (
              <span style={{ display: 'block', fontSize: '0.68rem', color: '#dc2626', fontWeight: 700, marginTop: '0.1rem' }}>
                Bloquant
              </span>
            )}
          </div>
        </button>
      ))}

      {!readOnly && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--color-fond)', borderRadius: '0.65rem', padding: '0.55rem 0.75rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>Points bloquants cochés</span>
            <span style={{ fontWeight: 700, color: tousOk ? '#16a34a' : '#dc2626' }}>{nbOk} / {nbBloquants}</span>
          </div>

          {erreur && <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-alerte-rouge)' }}>{erreur}</p>}

          <button
            className="btn btn-lg btn-full"
            style={{ background: saved ? '#16a34a' : 'var(--color-ydem)', color: '#fff' }}
            onClick={enregistrer}
            disabled={saving}
          >
            {saving
              ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
              : saved
              ? <><CheckCircle size={18} /> Enregistré</>
              : isChef
              ? 'Vérifier et enregistrer'
              : 'Enregistrer ma checklist'}
          </button>
        </>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
