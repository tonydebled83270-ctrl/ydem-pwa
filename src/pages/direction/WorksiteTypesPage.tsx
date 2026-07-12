import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { WorksiteType, WorksiteTypeStep, StepChecklistItem } from '@/types'
import {
  Plus, Trash2, Save, Loader, ChevronLeft,
  ChevronUp, ChevronDown, AlertTriangle, Sun, AlertOctagon,
  CheckSquare, Edit2, ChevronRight,
} from 'lucide-react'


const STANDARD_STEPS_CFG = [
  { id: 'installation', label: 'Installation'          },
  { id: 'protection',   label: 'Protection / Masquage' },
  { id: 'sablage',      label: 'Sablage'               },
  { id: 'rincage',      label: 'Rinçage / Re-sablage'  },
  { id: 'peinture',     label: 'Peinture'              },
  { id: 'repli',        label: 'Repli / Contrôle final'},
]

function newId() { return `${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }
function newStep(ordre: number): WorksiteTypeStep {
  return { id: newId(), label: '', ordre, checklist: [], checklist_debut: [], checklist_debut_confine: [] }
}

/* ── Contexte transmis à la page éditeur ── */
interface EditorCtx {
  title:    string                              // ex : "☀ Matin — Sablage HP"
  subtitle: string                              // ex : "Flappage ST3"
  kind:     'matin' | 'fin'
  initial:  StepChecklistItem[]
  save:     (items: StepChecklistItem[]) => Promise<void>
  onBack:   () => void
}

/* ────────────────────────────────────────────────────────────────
   PAGE ÉDITEUR DE CHECKLIST — propre, dédiée, simple
──────────────────────────────────────────────────────────────── */
function ChecklistEditorPage({ ctx }: { ctx: EditorCtx }) {
  const [items,      setItems]      = useState<StepChecklistItem[]>(ctx.initial)
  const [saving,     setSaving]     = useState(false)
  const [saved,      setSaved]      = useState(false)
  const [error,      setError]      = useState<string | null>(null)
  const [library,    setLibrary]    = useState<{ label: string; bloquant: boolean }[]>([])
  const [libLoading, setLibLoading] = useState(true)

  /* Charge tous les points existants (templates + types customs) */
  useEffect(() => {
    async function load() {
      const collected: { label: string; bloquant: boolean }[] = []

      /* 1. Templates Standard Ydem — chargés par scope, pas par UUID */
      const scopeFilter = ctx.kind === 'matin'
        ? ['debut_journee', 'debut_journee_confine']
        : ['operation']

      const { data: tpls } = await supabase
        .from('checklist_templates').select('items').in('scope', scopeFilter)
      ;(tpls ?? []).forEach((t: any) =>
        (t.items as StepChecklistItem[] ?? []).forEach(i => {
          if (i.label?.trim()) collected.push({ label: i.label.trim(), bloquant: !!i.bloquant })
        })
      )

      /* 2. Points issus des types de chantier customs */
      const { data: types } = await supabase.from('worksite_types').select('steps')
      ;(types ?? []).forEach((t: any) =>
        (t.steps as WorksiteTypeStep[] ?? []).forEach(s => {
          const list = ctx.kind === 'matin' ? (s.checklist_debut ?? []) : (s.checklist ?? [])
          list.forEach(i => {
            if (i.label?.trim()) collected.push({ label: i.label.trim(), bloquant: !!i.bloquant })
          })
        })
      )

      /* Dédoublonnage insensible à la casse */
      const seen = new Set<string>()
      const unique: { label: string; bloquant: boolean }[] = []
      collected.forEach(e => {
        const key = e.label.toLowerCase()
        if (!seen.has(key)) { seen.add(key); unique.push(e) }
      })

      setLibrary(unique)
      setLibLoading(false)
    }
    load()
  }, [ctx.kind])

  function addItem() { setItems(p => [...p, { id: newId(), label: '', bloquant: false }]) }
  function removeItem(id: string) { setItems(p => p.filter(i => i.id !== id)) }
  function updateLabel(id: string, label: string) { setItems(p => p.map(i => i.id === id ? { ...i, label } : i)) }
  function toggleBloquant(id: string) { setItems(p => p.map(i => i.id === id ? { ...i, bloquant: !i.bloquant } : i)) }

  function pickFromLibrary(entry: { label: string; bloquant: boolean }) {
    setItems(p => [...p, { id: newId(), label: entry.label, bloquant: entry.bloquant }])
  }

  async function save() {
    setSaving(true); setError(null)
    try {
      await ctx.save(items.filter(i => i.label.trim()))
      setSaved(true)
      setTimeout(() => ctx.onBack(), 800)
    } catch {
      setError('Erreur lors de la sauvegarde. Réessaie.')
      setSaving(false)
    }
  }

  return (
    <div>
      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
        <button onClick={ctx.onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: '0.1rem', color: 'var(--color-texte-doux)' }}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>{ctx.title}</h2>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>{ctx.subtitle}</p>
        </div>
        <button
          onClick={save}
          disabled={saving || saved}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1.1rem', borderRadius: '0.6rem', border: 'none', background: saved ? '#16a34a' : 'var(--color-ydem)', color: '#fff', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer' }}
        >
          {saving
            ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
            : saved
            ? '✓ Enregistré'
            : <><Save size={14} /> Enregistrer</>}
        </button>
      </div>

      {error && (
        <div style={{ display: 'flex', gap: '0.5rem', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '0.65rem', padding: '0.65rem', margin: '0.75rem 0', color: '#dc2626', fontSize: '0.85rem' }}>
          <AlertTriangle size={15} style={{ flexShrink: 0 }} /> {error}
        </div>
      )}

      {/* Liste des points */}
      <div className="card" style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {items.length === 0 && (
          <p style={{ margin: '0.25rem 0', fontSize: '0.85rem', color: 'var(--color-texte-doux)', fontStyle: 'italic' }}>
            Aucun point pour l'instant.
          </p>
        )}

        {items.map((item, idx) => (
          <div key={item.id} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
            {/* Numéro */}
            <span style={{ width: '20px', textAlign: 'center', paddingTop: '0.55rem', fontSize: '0.72rem', color: 'var(--color-texte-doux)', flexShrink: 0 }}>
              {idx + 1}
            </span>

            {/* Champ texte */}
            <textarea
              className="input"
              value={item.label}
              onChange={e => updateLabel(item.id, e.target.value)}
              placeholder="Point de contrôle…"
              rows={1}
              style={{ flex: 1, fontSize: '0.88rem', resize: 'none', fontFamily: 'inherit', overflowY: 'hidden', lineHeight: '1.4' }}
              onInput={e => {
                const el = e.currentTarget
                el.style.height = 'auto'
                el.style.height = el.scrollHeight + 'px'
              }}
            />

            {/* Bloquant */}
            <button
              onClick={() => toggleBloquant(item.id)}
              title={item.bloquant ? 'Bloquant — cliquer pour désactiver' : 'Non bloquant — cliquer pour rendre bloquant'}
              style={{
                padding: '0.35rem 0.6rem', borderRadius: '0.45rem', border: '1.5px solid', cursor: 'pointer',
                flexShrink: 0, marginTop: '0.1rem', fontSize: '0.72rem', fontWeight: 700, whiteSpace: 'nowrap',
                borderColor: item.bloquant ? '#fca5a5' : 'var(--color-bordure)',
                background:  item.bloquant ? '#fee2e2' : 'transparent',
                color:       item.bloquant ? '#dc2626' : 'var(--color-texte-doux)',
              }}
            >
              {item.bloquant ? '⛔ Bloquant' : 'Non bloquant'}
            </button>

            {/* Supprimer */}
            <button
              onClick={() => removeItem(item.id)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', padding: '0.35rem', flexShrink: 0, marginTop: '0.05rem', display: 'flex' }}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}

        <button
          onClick={addItem}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.25rem', padding: '0.5rem 0.65rem', background: 'none', border: '1.5px dashed var(--color-bordure)', borderRadius: '0.5rem', cursor: 'pointer', color: 'var(--color-texte-doux)', fontSize: '0.85rem' }}
        >
          <Plus size={14} /> Ajouter un point
        </button>
      </div>

      {/* Bibliothèque de points existants */}
      <div className="card" style={{ marginTop: '0.75rem' }}>
        <p style={{ margin: '0 0 0.6rem', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-texte-doux)' }}>
          Choisir depuis les checklists existantes
        </p>

        {libLoading ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--color-texte-doux)', fontSize: '0.82rem' }}>
            <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> Chargement…
          </div>
        ) : library.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontStyle: 'italic' }}>
            Aucun point trouvé dans les autres checklists.
          </p>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {library.map(entry => {
              const already = items.some(i => i.label.toLowerCase() === entry.label.toLowerCase())
              return (
                <button
                  key={entry.label}
                  onClick={() => !already && pickFromLibrary(entry)}
                  disabled={already}
                  title={already ? 'Déjà dans la liste' : entry.bloquant ? 'Point bloquant' : 'Ajouter'}
                  style={{
                    padding: '0.3rem 0.7rem',
                    borderRadius: '999px',
                    border: '1.5px solid',
                    fontSize: '0.78rem',
                    cursor: already ? 'default' : 'pointer',
                    borderColor: already ? '#86efac' : entry.bloquant ? '#fca5a5' : 'var(--color-bordure)',
                    background:  already ? '#f0fdf4' : entry.bloquant ? '#fff5f5' : 'var(--color-fond)',
                    color:       already ? '#16a34a' : entry.bloquant ? '#dc2626' : 'var(--color-texte)',
                    opacity: already ? 0.75 : 1,
                  }}
                >
                  {already ? '✓ ' : '+ '}{entry.label}
                </button>
              )
            })}
          </div>
        )}
      </div>

      <p style={{ margin: '0.75rem 0 0', fontSize: '0.72rem', color: 'var(--color-texte-doux)', lineHeight: 1.5 }}>
        Les points en <span style={{ color: '#dc2626', fontWeight: 700 }}>rouge</span> sont bloquants dans leur checklist d'origine.
        Un point <strong>bloquant</strong> empêche de valider la checklist tant qu'il n'est pas coché.
      </p>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────
   Ligne checklist dans une fiche type (bouton "Modifier →")
──────────────────────────────────────────────────────────────── */
function ChecklistRow({
  icon, label, count, onEdit,
}: {
  icon: React.ReactNode
  label: string
  count: number
  onEdit: () => void
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)', flex: 1 }}>
        {icon}
        {label}
        <span style={{ fontWeight: 700, color: count > 0 ? 'var(--color-texte)' : '#94a3b8', marginLeft: '0.2rem' }}>
          {count > 0 ? `· ${count} pt${count > 1 ? 's' : ''}` : '· vide'}
        </span>
      </span>
      <button
        onClick={onEdit}
        style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.6rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', background: 'none', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}
      >
        Modifier <ChevronRight size={12} />
      </button>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────
   Vue Standard Ydem
──────────────────────────────────────────────────────────────── */
/* Clé sémantique pour un template (indépendante de l'UUID) */
function tplKey(scope: string, opType?: string | null) {
  return `${scope}:${opType ?? 'null'}`
}

function StandardYdemView({
  onBack,
  onOpenEditor,
}: {
  onBack: () => void
  onOpenEditor: (ctx: EditorCtx) => void
}) {
  const { user } = useAuth()
  /* map sémantique → { id en base, items } */
  const [tplData, setTplData] = useState<Record<string, { id: string; items: StepChecklistItem[] }>>({})
  const [loading,  setLoading]  = useState(true)

  useEffect(() => {
    supabase.from('checklist_templates').select('id, scope, operation_type, items')
      .then(({ data }) => {
        const map: Record<string, { id: string; items: StepChecklistItem[] }> = {}
        ;(data ?? []).forEach((r: any) => {
          map[tplKey(r.scope, r.operation_type)] = { id: r.id, items: r.items ?? [] }
        })
        setTplData(map)
        setLoading(false)
      })
  }, [])

  async function saveTpl(key: string, items: StepChecklistItem[]) {
    const entry = tplData[key]
    if (!entry) throw new Error('Template introuvable')
    const { error } = await supabase
      .from('checklist_templates')
      .update({ items, defined_by: user?.id ?? null })
      .eq('id', entry.id)
    if (error) throw error
    setTplData(prev => ({ ...prev, [key]: { ...entry, items } }))
  }

  function openTpl(key: string, title: string, kind: 'matin' | 'fin') {
    onOpenEditor({
      title,
      subtitle: 'Standard Ydem',
      kind,
      initial: tplData[key]?.items ?? [],
      save: items => saveTpl(key, items),
      onBack,
    })
  }

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
      <Loader size={24} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
    </div>
  )

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: '0.1rem', color: 'var(--color-texte-doux)' }}>
          <ChevronLeft size={22} />
        </button>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Standard Ydem</h2>
          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>6 étapes fixes · checklists communes</p>
        </div>
      </div>

      {/* Checklists matin */}
      <div className="card" style={{ marginBottom: '0.75rem' }}>
        <p style={{ margin: '0 0 0.5rem', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-texte-doux)' }}>
          Checklists matin
        </p>
        <ChecklistRow
          icon={<Sun size={14} color="#1e7aad" />}
          label="Standard"
          count={(tplData[tplKey('debut_journee')]?.items ?? []).length}
          onEdit={() => openTpl(tplKey('debut_journee'), '☀ Matin standard', 'matin')}
        />
        <div style={{ height: '0.5px', background: 'var(--color-bordure)', margin: '0.1rem 0' }} />
        <ChecklistRow
          icon={<AlertOctagon size={14} color="#92400e" />}
          label="Espace confiné"
          count={(tplData[tplKey('debut_journee_confine')]?.items ?? []).length}
          onEdit={() => openTpl(tplKey('debut_journee_confine'), '⚠ Matin espace confiné', 'matin')}
        />
      </div>

      {/* Fin d'étape */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        {STANDARD_STEPS_CFG.map((step, i) => (
          <div key={step.id} className="card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
              <span style={{ width: '22px', height: '22px', background: 'var(--color-fond)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', flexShrink: 0 }}>
                {i + 1}
              </span>
              <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>{step.label}</span>
            </div>
            <ChecklistRow
              icon={<CheckSquare size={14} color="#16a34a" />}
              label="Fin d'étape"
              count={(tplData[tplKey('operation', step.id)]?.items ?? []).length}
              onEdit={() => openTpl(tplKey('operation', step.id), `✓ Fin d'étape — ${step.label}`, 'fin')}
            />
          </div>
        ))}
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────
   Vue édition d'un type custom
──────────────────────────────────────────────────────────────── */
function CustomTypeView({
  initial,
  onSaved,
  onBack,
  onOpenEditor,
}: {
  initial: WorksiteType | null
  onSaved: () => void
  onBack: () => void
  onOpenEditor: (ctx: EditorCtx) => void
}) {
  const { user } = useAuth()

  const [name,        setName]        = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [steps,       setSteps]       = useState<WorksiteTypeStep[]>(initial?.steps ?? [])
  const [saving,      setSaving]      = useState(false)
  const [error,       setError]       = useState<string | null>(null)

  /* Rafraîchit les steps depuis la DB (après retour de l'éditeur) */
  const refreshSteps = useCallback(async () => {
    if (!initial) return
    const { data } = await supabase.from('worksite_types').select('steps').eq('id', initial.id).single()
    if (data) setSteps((data as any).steps ?? [])
  }, [initial])

  function addStep() { setSteps(p => [...p, newStep(p.length + 1)]) }
  function deleteStep(i: number) {
    setSteps(p => p.filter((_, j) => j !== i).map((s, j) => ({ ...s, ordre: j + 1 })))
  }
  function moveStep(i: number, dir: -1 | 1) {
    const next = [...steps]; const j = i + dir
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    setSteps(next.map((s, k) => ({ ...s, ordre: k + 1 })))
  }
  function updateStepLabel(i: number, label: string) {
    setSteps(p => p.map((s, j) => j === i ? { ...s, label } : s))
  }
  function updateStepType(i: number, type: string) {
    setSteps(p => p.map((s, j) => j === i ? { ...s, type: type as any || undefined } : s))
  }

  async function saveStructure() {
    if (!name.trim()) { setError('Le nom est obligatoire.'); return }
    if (steps.some(s => !s.label.trim())) { setError('Toutes les étapes doivent avoir un nom.'); return }
    setSaving(true); setError(null)

    const payload = {
      name:        name.trim(),
      description: description.trim() || null,
      steps:       steps.map((s, i) => ({ ...s, ordre: i + 1 })),
      created_by:  user?.id ?? null,
    }

    const { error: e } = initial
      ? await supabase.from('worksite_types').update(payload).eq('id', initial.id)
      : await supabase.from('worksite_types').insert(payload)

    setSaving(false)
    if (e) { setError('Erreur lors de la sauvegarde.'); return }
    onSaved()
  }

  /* Sauvegarde d'une checklist pour une étape */
  async function makeChecklistSave(stepId: string, kind: 'matin' | 'fin') {
    return async (items: StepChecklistItem[]) => {
      if (!initial) {
        /* Nouveau type non encore sauvegardé — met à jour le state local */
        setSteps(prev => prev.map(s => {
          if (s.id !== stepId) return s
          return kind === 'matin'
            ? { ...s, checklist_debut: items, checklist_debut_confine: items }
            : { ...s, checklist: items }
        }))
        return
      }
      /* Type existant — lit les steps depuis la DB pour éviter les conflits */
      const { data: current } = await supabase.from('worksite_types').select('steps').eq('id', initial.id).single()
      const newSteps = ((current as any)?.steps ?? []).map((s: WorksiteTypeStep) => {
        if (s.id !== stepId) return s
        return kind === 'matin'
          ? { ...s, checklist_debut: items, checklist_debut_confine: items }
          : { ...s, checklist: items }
      })
      const { error } = await supabase.from('worksite_types').update({ steps: newSteps }).eq('id', initial.id)
      if (error) throw error
    }
  }

  function openEditor(step: WorksiteTypeStep, kind: 'matin' | 'fin') {
    const kindLabel = kind === 'matin' ? '☀ Matin' : "✓ Fin d'étape"
    const items = kind === 'matin' ? (step.checklist_debut ?? []) : (step.checklist ?? [])

    onOpenEditor({
      title:    `${kindLabel} — ${step.label || 'Étape sans nom'}`,
      subtitle: name || 'Nouveau type',
      kind,
      initial:  items,
      save:     async (newItems) => {
        const fn = await makeChecklistSave(step.id, kind)
        await fn(newItems)
      },
      onBack:   async () => {
        await refreshSteps()
      },
    })
  }

  return (
    <div>
      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: '0.1rem', color: 'var(--color-texte-doux)' }}>
          <ChevronLeft size={22} />
        </button>
        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, flex: 1 }}>
          {initial ? name || 'Modifier le type' : 'Nouveau type de chantier'}
        </h2>
        <button onClick={saveStructure} disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', borderRadius: '0.6rem', border: 'none', background: 'var(--color-ydem)', color: '#fff', fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer' }}>
          {saving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Save size={14} />}
          Sauvegarder
        </button>
      </div>

      {error && (
        <div style={{ display: 'flex', gap: '0.5rem', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '0.65rem', padding: '0.65rem', marginBottom: '1rem', color: '#dc2626', fontSize: '0.85rem' }}>
          <AlertTriangle size={15} style={{ flexShrink: 0 }} /> {error}
        </div>
      )}

      {/* Nom + description */}
      <div className="card" style={{ marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>Nom du type *</label>
          <input className="input" value={name} onChange={e => setName(e.target.value)}
            placeholder="Ex : Flappage ST3, Application carène, Lavage HP…" />
        </div>
        <div>
          <label style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.3rem' }}>Description</label>
          <textarea className="input" value={description} onChange={e => setDescription(e.target.value)}
            rows={2} placeholder="Description courte…"
            style={{ resize: 'vertical', fontFamily: 'inherit', fontSize: '0.9rem' }} />
        </div>
      </div>

      {/* Étapes */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
        <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-texte-doux)' }}>
          Étapes & checklists
        </p>
        <button onClick={addStep} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.75rem', borderRadius: '0.55rem', border: '1.5px solid var(--color-ydem)', background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
          <Plus size={14} /> Ajouter une étape
        </button>
      </div>

      {steps.length === 0 && (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0, fontStyle: 'italic', fontSize: '0.85rem' }}>Aucune étape — clique sur "Ajouter une étape"</p>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
        {steps.map((step, i) => (
          <div key={step.id} className="card">
            {/* Nom de l'étape */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.6rem' }}>
              <span style={{ width: '22px', height: '22px', background: 'var(--color-fond)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)', flexShrink: 0 }}>
                {i + 1}
              </span>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                <input
                  className="input"
                  value={step.label}
                  onChange={e => updateStepLabel(i, e.target.value)}
                  placeholder="Nom de l'étape…"
                  style={{ fontWeight: 600, fontSize: '0.9rem', padding: '0.3rem 0.55rem' }}
                />
                <select
                  value={step.type ?? ''}
                  onChange={e => updateStepType(i, e.target.value)}
                  style={{ fontSize: '0.75rem', padding: '0.25rem 0.45rem', borderRadius: '0.4rem', border: '1px solid var(--color-bordure)', background: 'var(--color-fond)', color: step.type ? 'var(--color-texte)' : 'var(--color-texte-doux)', cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  <option value="">— Type de base (optionnel) —</option>
                  <option value="installation">Installation</option>
                  <option value="protection">Protection / Masquage</option>
                  <option value="sablage">Sablage ★ photos obligatoires</option>
                  <option value="rincage">Rinçage / Re-sablage</option>
                  <option value="peinture">Peinture ★ photos + conditions météo</option>
                  <option value="repli">Repli / Contrôle final ★ photos obligatoires</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: '0.2rem', flexShrink: 0 }}>
                <button onClick={() => moveStep(i, -1)} disabled={i === 0} style={{ background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '0.35rem', padding: '0.2rem 0.3rem', cursor: 'pointer', color: 'var(--color-texte-doux)', display: 'flex' }}>
                  <ChevronUp size={13} />
                </button>
                <button onClick={() => moveStep(i, 1)} disabled={i === steps.length - 1} style={{ background: 'none', border: '1px solid var(--color-bordure)', borderRadius: '0.35rem', padding: '0.2rem 0.3rem', cursor: 'pointer', color: 'var(--color-texte-doux)', display: 'flex' }}>
                  <ChevronDown size={13} />
                </button>
                <button onClick={() => deleteStep(i)} style={{ background: 'none', border: '1px solid #fca5a5', borderRadius: '0.35rem', padding: '0.2rem 0.3rem', cursor: 'pointer', color: '#dc2626', display: 'flex' }}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* Checklists de l'étape */}
            <div style={{ borderTop: '1px solid var(--color-bordure)', paddingTop: '0.45rem', display: 'flex', flexDirection: 'column' }}>
              <ChecklistRow
                icon={<Sun size={13} color="#1e7aad" />}
                label="Matin"
                count={(step.checklist_debut ?? []).length}
                onEdit={() => openEditor(step, 'matin')}
              />
              <div style={{ height: '0.5px', background: 'var(--color-bordure)' }} />
              <ChecklistRow
                icon={<CheckSquare size={13} color="#16a34a" />}
                label="Fin d'étape"
                count={(step.checklist ?? []).length}
                onEdit={() => openEditor(step, 'fin')}
              />
            </div>
          </div>
        ))}
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────
   PAGE PRINCIPALE
──────────────────────────────────────────────────────────────── */
type MainView =
  | { mode: 'list' }
  | { mode: 'standard' }
  | { mode: 'custom'; type: WorksiteType | null }
  | { mode: 'editor'; ctx: EditorCtx; prevMode: 'standard' | 'custom' }

export default function WorksiteTypesPage() {
  const [types,    setTypes]    = useState<WorksiteType[]>([])
  const [loading,  setLoading]  = useState(true)
  const [view,     setView]     = useState<MainView>({ mode: 'list' })
  const [deleting, setDeleting] = useState<string | null>(null)

  /* Type courant quand on est en mode 'custom' (pour le retour depuis l'éditeur) */
  const [currentCustomType, setCurrentCustomType] = useState<WorksiteType | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase.from('worksite_types').select('*').order('created_at', { ascending: true })
    setTypes((data ?? []) as WorksiteType[])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  function goList() { setView({ mode: 'list' }); load() }

  function openEditor(ctx: EditorCtx, prevMode: 'standard' | 'custom') {
    setView({ mode: 'editor', ctx, prevMode })
  }

  async function deleteType(id: string) {
    if (!confirm('Supprimer ce type ? Les chantiers existants ne seront pas affectés.')) return
    setDeleting(id)
    await supabase.from('worksite_types').delete().eq('id', id)
    setDeleting(null); load()
  }

  /* Wrapper openEditor avec gestion du prevMode */
  function makeOpenEditorForStandard() {
    return (ctx: EditorCtx) => {
      const wrappedCtx: EditorCtx = {
        ...ctx,
        onBack: async () => {
          setView({ mode: 'standard' })
          await ctx.onBack?.()
        },
      }
      openEditor(wrappedCtx, 'standard')
    }
  }

  function makeOpenEditorForCustom() {
    return (ctx: EditorCtx) => {
      const wrappedCtx: EditorCtx = {
        ...ctx,
        onBack: async () => {
          await ctx.onBack?.()  // refreshSteps dans CustomTypeView
          /* Ensuite on revient à la vue custom — le state est mis à jour par refreshSteps */
          setView(v => v.mode === 'editor' ? { mode: 'custom', type: currentCustomType } : v)
        },
      }
      openEditor(wrappedCtx, 'custom')
    }
  }

  /* ── Rendu selon la vue ── */
  if (view.mode === 'editor') {
    return <ChecklistEditorPage ctx={view.ctx} />
  }

  if (view.mode === 'standard') {
    return (
      <StandardYdemView
        onBack={goList}
        onOpenEditor={makeOpenEditorForStandard()}
      />
    )
  }

  if (view.mode === 'custom') {
    return (
      <CustomTypeView
        initial={view.type}
        onSaved={goList}
        onBack={goList}
        onOpenEditor={makeOpenEditorForCustom()}
      />
    )
  }

  /* ── Liste ── */
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Types de chantier</h1>
        <button
          onClick={() => { setCurrentCustomType(null); setView({ mode: 'custom', type: null }) }}
          className="btn btn-primary"
          style={{ padding: '0.5rem 1rem', fontSize: '0.88rem', gap: '0.35rem' }}
        >
          <Plus size={16} /> Nouveau
        </button>
      </div>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
        Clique sur un type pour voir ses étapes et modifier ses checklists.
      </p>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>

          {/* Standard Ydem */}
          <button
            onClick={() => setView({ mode: 'standard' })}
            style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.9rem 1rem', background: 'var(--color-surface)', borderRadius: '0.75rem', border: '1.5px solid var(--color-ydem)', cursor: 'pointer', textAlign: 'left', width: '100%' }}
          >
            <div style={{ flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>Standard Ydem</p>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                6 étapes fixes · Checklists matin + fin d'opération
              </p>
            </div>
            <Edit2 size={16} color="var(--color-texte-doux)" />
          </button>

          {/* Types custom */}
          {types.map(t => {
            const nbSteps = (t.steps ?? []).length
            const nbMatin = (t.steps ?? []).reduce((a, s) => a + ((s.checklist_debut ?? []).length > 0 ? 1 : 0), 0)
            const nbFin   = (t.steps ?? []).reduce((a, s) => a + ((s.checklist ?? []).length > 0 ? 1 : 0), 0)
            return (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--color-surface)', borderRadius: '0.75rem', border: '1.5px solid var(--color-bordure)', padding: '0.9rem 1rem' }}>
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{t.name}</p>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
                    {nbSteps} étape{nbSteps > 1 ? 's' : ''}
                    {nbMatin > 0 && ` · ${nbMatin} ☀ matin`}
                    {nbFin   > 0 && ` · ${nbFin} ✓ fin`}
                  </p>
                </div>
                <button
                  onClick={() => { setCurrentCustomType(t); setView({ mode: 'custom', type: t }) }}
                  style={{ padding: '0.4rem 0.75rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', background: 'none', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 }}
                >
                  Modifier
                </button>
                <button
                  onClick={() => deleteType(t.id)}
                  disabled={deleting === t.id}
                  style={{ padding: '0.4rem 0.5rem', borderRadius: '0.5rem', border: '1.5px solid #fca5a5', background: '#fee2e2', cursor: 'pointer', color: '#dc2626', display: 'flex', alignItems: 'center' }}
                >
                  {deleting === t.id ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Trash2 size={14} />}
                </button>
              </div>
            )
          })}

          {types.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
              <p style={{ margin: '0 0 1rem', fontWeight: 500 }}>Aucun type personnalisé.</p>
              <button className="btn btn-primary btn-lg" onClick={() => { setCurrentCustomType(null); setView({ mode: 'custom', type: null }) }}>
                <Plus size={18} /> Créer le premier type
              </button>
            </div>
          )}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
