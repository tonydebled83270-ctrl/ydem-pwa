import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import type { Conteneur, ConteneurItem, CategorieConteneur, EtatItem } from '@/types'
import { CATEGORIE_CFG } from '@/types'
import { ChevronLeft, ChevronDown, ChevronUp, Plus, Pencil, Trash2, Loader, CheckCircle, X, AlertTriangle, Wrench } from 'lucide-react'

const ETAT_CFG: Record<EtatItem, { label: string; bg: string; color: string }> = {
  ok:    { label: 'OK',    bg: 'transparent',  color: 'transparent' },
  panne: { label: 'PANNE', bg: '#fee2e2',       color: '#dc2626'     },
  usure: { label: 'USURE', bg: '#fff7ed',       color: '#ea580c'     },
}

const CATEGORIES = Object.keys(CATEGORIE_CFG) as CategorieConteneur[]

interface ItemForm {
  label: string
  qty: string
  unit: string
}

const EMPTY_FORM: ItemForm = { label: '', qty: '1', unit: 'u' }

export default function ConteneurDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [conteneur,  setConteneur]  = useState<Conteneur | null>(null)
  const [items,      setItems]      = useState<ConteneurItem[]>([])
  const [loading,    setLoading]    = useState(true)

  /* Catégories ouvertes */
  const [ouvertes,   setOuvertes]   = useState<Set<string>>(new Set())

  /* Formulaire d'ajout/édition */
  const [addingFor,  setAddingFor]  = useState<CategorieConteneur | null>(null)
  const [editingId,  setEditingId]  = useState<string | null>(null)
  const [form,       setForm]       = useState<ItemForm>(EMPTY_FORM)
  const [saving,     setSaving]     = useState(false)
  const [deleting,   setDeleting]   = useState<string | null>(null)

  /* Édition nom conteneur */
  const [editNom,    setEditNom]    = useState(false)
  const [nom,        setNom]        = useState('')
  const [savingNom,  setSavingNom]  = useState(false)

  async function load() {
    if (!id) return
    const [{ data: c }, { data: it }] = await Promise.all([
      supabase.from('conteneurs').select('*').eq('id', id).single(),
      supabase.from('conteneur_items').select('*').eq('conteneur_id', id).order('categorie').order('label'),
    ])
    if (c) { setConteneur(c as Conteneur); setNom(c.name) }
    setItems((it ?? []) as ConteneurItem[])
    setLoading(false)
  }

  useEffect(() => { load() }, [id])

  function toggleCategorie(cat: string) {
    setOuvertes(prev => {
      const next = new Set(prev)
      next.has(cat) ? next.delete(cat) : next.add(cat)
      return next
    })
  }

  function startAdd(cat: CategorieConteneur) {
    setEditingId(null); setAddingFor(cat); setForm(EMPTY_FORM)
    setOuvertes(prev => new Set([...prev, cat]))
  }

  function startEdit(item: ConteneurItem) {
    setAddingFor(null)
    setEditingId(item.id)
    setForm({ label: item.label, qty: String(item.qty), unit: item.unit })
    setOuvertes(prev => new Set([...prev, item.categorie]))
  }

  function cancelForm() {
    setAddingFor(null); setEditingId(null); setForm(EMPTY_FORM)
  }

  async function saveItem() {
    if (!id || !form.label.trim() || !form.qty) return
    setSaving(true)

    if (editingId) {
      await supabase.from('conteneur_items').update({
        label: form.label.trim(),
        qty:   parseFloat(form.qty),
        unit:  form.unit.trim() || 'u',
        updated_at: new Date().toISOString(),
      }).eq('id', editingId)
    } else {
      await supabase.from('conteneur_items').insert({
        conteneur_id: id,
        categorie:    addingFor,
        label:        form.label.trim(),
        qty:          parseFloat(form.qty),
        unit:         form.unit.trim() || 'u',
      })
    }

    setSaving(false); cancelForm(); await load()
  }

  async function deleteItem(itemId: string) {
    setDeleting(itemId)
    await supabase.from('conteneur_items').delete().eq('id', itemId)
    setDeleting(null); await load()
  }

  async function setEtat(itemId: string, etat: EtatItem) {
    await supabase.from('conteneur_items').update({ etat, updated_at: new Date().toISOString() }).eq('id', itemId)
    setItems(prev => prev.map(i => i.id === itemId ? { ...i, etat } : i))
  }

  async function saveNom() {
    if (!id || !nom.trim()) return
    setSavingNom(true)
    await supabase.from('conteneurs').update({ name: nom.trim() }).eq('id', id)
    setSavingNom(false); setEditNom(false)
    setConteneur(c => c ? { ...c, name: nom.trim() } : c)
  }

  if (loading) return (
    <div style={{ minHeight: '100svh', background: 'var(--color-fond)', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '4rem' }}>
        <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
      </div>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )

  return (
    <div style={{ minHeight: '100svh', background: 'var(--color-fond)', display: 'flex', flexDirection: 'column' }}>
      {/* En-tête */}
      <header className="page-header">
        <button
          onClick={() => navigate(-1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
        >
          <ChevronLeft size={22} />
          <span style={{ fontSize: '0.9rem' }}>Retour</span>
        </button>

        {/* Nom éditable */}
        {editNom ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flex: 1, margin: '0 0.5rem' }}>
            <input
              className="input"
              value={nom}
              onChange={e => setNom(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && saveNom()}
              style={{ flex: 1, fontSize: '0.95rem', fontWeight: 700 }}
              autoFocus
            />
            <button onClick={saveNom} disabled={savingNom}
              style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.4rem 0.7rem', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 700 }}>
              {savingNom ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <CheckCircle size={14} />}
            </button>
            <button onClick={() => { setEditNom(false); setNom(conteneur?.name ?? '') }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.4rem', color: 'var(--color-texte-doux)' }}>
              <X size={16} />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setEditNom(true)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', margin: 0, padding: '0.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <h1 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>{conteneur?.name ?? '—'}</h1>
            <Pencil size={14} color="var(--color-texte-doux)" />
          </button>
        )}

        <div style={{ width: '70px' }} />
      </header>

      {/* Corps — accordéon par catégorie */}
      <div style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingBottom: '3rem' }}>
        {CATEGORIES.map(cat => {
          const cfg       = CATEGORIE_CFG[cat]
          const catItems  = items.filter(i => i.categorie === cat)
          const isOpen    = ouvertes.has(cat)
          const isAdding  = addingFor === cat
          const nbItems   = catItems.length

          return (
            <div key={cat} style={{ background: 'var(--color-surface)', borderRadius: '0.85rem', overflow: 'hidden', border: '1px solid var(--color-bordure)' }}>

              {/* En-tête catégorie (cliquable) */}
              <button
                onClick={() => toggleCategorie(cat)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.9rem 1rem', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left' }}
              >
                <span style={{ fontSize: '1.3rem' }}>{cfg.emoji}</span>
                <span style={{ flex: 1, fontWeight: 700, fontSize: '0.95rem' }}>{cfg.label}</span>
                {nbItems > 0 && (
                  <span style={{ background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', borderRadius: '999px', padding: '0.1rem 0.6rem', fontSize: '0.75rem', fontWeight: 700 }}>
                    {nbItems} article{nbItems > 1 ? 's' : ''}
                  </span>
                )}
                {isOpen
                  ? <ChevronUp size={18} color="var(--color-texte-doux)" />
                  : <ChevronDown size={18} color="var(--color-texte-doux)" />}
              </button>

              {/* Contenu si ouvert */}
              {isOpen && (
                <div style={{ borderTop: '1px solid var(--color-bordure)', padding: '0.75rem' }}>

                  {/* Liste des items */}
                  {catItems.length === 0 && !isAdding && (
                    <p style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)', textAlign: 'center' }}>
                      Aucun article dans cette catégorie.
                    </p>
                  )}

                  {catItems.map(item => {
                    const isEditingThis = editingId === item.id
                    const isDeletingThis = deleting === item.id

                    if (isEditingThis) {
                      return (
                        <div key={item.id} style={{ marginBottom: '0.5rem' }}>
                          <ItemFormInline
                            form={form}
                            setForm={setForm}
                            onSave={saveItem}
                            onCancel={cancelForm}
                            saving={saving}
                            labelPlaceholder="Nom de l'article"
                          />
                        </div>
                      )
                    }

                    const etat = item.etat ?? 'ok'
                    return (
                      <div key={item.id} style={{ borderBottom: '1px solid var(--color-bordure)', padding: '0.55rem 0.25rem' }}>
                        {/* Ligne principale */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          {/* Quantité */}
                          <div style={{
                            background: etat === 'panne' ? '#fee2e2' : etat === 'usure' ? '#fff7ed' : 'var(--color-ydem-light)',
                            borderRadius: '0.5rem', padding: '0.25rem 0.6rem', textAlign: 'center', minWidth: '3rem', flexShrink: 0,
                          }}>
                            <span style={{ fontWeight: 800, fontSize: '1rem', color: etat === 'panne' ? '#dc2626' : etat === 'usure' ? '#ea580c' : 'var(--color-ydem-dark)' }}>
                              {item.qty}
                            </span>
                            <span style={{ fontSize: '0.65rem', display: 'block', lineHeight: 1, marginTop: '0.05rem', color: etat === 'panne' ? '#dc2626' : etat === 'usure' ? '#ea580c' : 'var(--color-ydem)' }}>
                              {item.unit}
                            </span>
                          </div>
                          {/* Label + badge état */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ fontSize: '0.9rem', fontWeight: 500 }}>{item.label}</span>
                            {etat !== 'ok' && (
                              <span style={{ marginLeft: '0.5rem', fontSize: '0.7rem', fontWeight: 800, background: ETAT_CFG[etat].bg, color: ETAT_CFG[etat].color, borderRadius: '0.35rem', padding: '0.1rem 0.45rem' }}>
                                {ETAT_CFG[etat].label}
                              </span>
                            )}
                          </div>
                          {/* Édition / suppression */}
                          <button onClick={() => startEdit(item)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.4rem', color: 'var(--color-texte-doux)' }} title="Modifier">
                            <Pencil size={16} />
                          </button>
                          <button onClick={() => deleteItem(item.id)} disabled={isDeletingThis} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.4rem', color: '#dc2626' }} title="Supprimer">
                            {isDeletingThis ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Trash2 size={16} />}
                          </button>
                        </div>

                        {/* Boutons PANNE / USURE */}
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.45rem', paddingLeft: '3.65rem' }}>
                          <button
                            onClick={() => setEtat(item.id, etat === 'panne' ? 'ok' : 'panne')}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '0.3rem',
                              padding: '0.3rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer',
                              border: '1.5px solid #dc2626',
                              background: etat === 'panne' ? '#dc2626' : 'transparent',
                              color: etat === 'panne' ? '#fff' : '#dc2626',
                            }}
                          >
                            <AlertTriangle size={13} /> PANNE
                          </button>
                          <button
                            onClick={() => setEtat(item.id, etat === 'usure' ? 'ok' : 'usure')}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '0.3rem',
                              padding: '0.3rem 0.75rem', borderRadius: '0.5rem', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer',
                              border: '1.5px solid #ea580c',
                              background: etat === 'usure' ? '#ea580c' : 'transparent',
                              color: etat === 'usure' ? '#fff' : '#ea580c',
                            }}
                          >
                            <Wrench size={13} /> USURE
                          </button>
                        </div>
                      </div>
                    )
                  })}

                  {/* Formulaire ajout */}
                  {isAdding && (
                    <div style={{ marginTop: '0.5rem' }}>
                      <ItemFormInline
                        form={form}
                        setForm={setForm}
                        onSave={saveItem}
                        onCancel={cancelForm}
                        saving={saving}
                        labelPlaceholder="Nom de l'article"
                      />
                    </div>
                  )}

                  {/* Bouton Ajouter */}
                  {!isAdding && !editingId && (
                    <button
                      onClick={() => startAdd(cat)}
                      style={{ marginTop: catItems.length > 0 ? '0.65rem' : 0, display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'none', border: '1.5px dashed var(--color-bordure)', borderRadius: '0.5rem', padding: '0.5rem 0.85rem', cursor: 'pointer', color: 'var(--color-ydem)', fontWeight: 700, fontSize: '0.85rem', width: '100%', justifyContent: 'center' }}
                    >
                      <Plus size={15} /> Ajouter un article
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

/* Formulaire inline réutilisable */
function ItemFormInline({
  form, setForm, onSave, onCancel, saving, labelPlaceholder,
}: {
  form: { label: string; qty: string; unit: string }
  setForm: (f: { label: string; qty: string; unit: string }) => void
  onSave: () => void
  onCancel: () => void
  saving: boolean
  labelPlaceholder: string
}) {
  return (
    <div style={{ background: 'var(--color-fond)', borderRadius: '0.65rem', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <input
        className="input"
        value={form.label}
        onChange={e => setForm({ ...form, label: e.target.value })}
        placeholder={labelPlaceholder}
        autoFocus
      />
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flex: 1 }}>
          <label style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap' }}>Qté :</label>
          <input
            className="input"
            type="number"
            min="0"
            step="any"
            value={form.qty}
            onChange={e => setForm({ ...form, qty: e.target.value })}
            style={{ textAlign: 'center', width: '80px' }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flex: 1 }}>
          <label style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap' }}>Unité :</label>
          <input
            className="input"
            value={form.unit}
            onChange={e => setForm({ ...form, unit: e.target.value })}
            placeholder="u"
            style={{ width: '60px' }}
          />
        </div>
      </div>
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <button
          onClick={onCancel}
          style={{ flex: 1, padding: '0.55rem', borderRadius: '0.55rem', background: 'var(--color-fond)', border: '1.5px solid var(--color-bordure)', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--color-texte-doux)', fontWeight: 500 }}
        >
          Annuler
        </button>
        <button
          onClick={onSave}
          disabled={saving || !form.label.trim() || !form.qty}
          style={{ flex: 2, padding: '0.55rem', borderRadius: '0.55rem', background: 'var(--color-ydem)', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', opacity: !form.label.trim() ? 0.6 : 1 }}
        >
          {saving
            ? <Loader size={15} style={{ animation: 'spin 1s linear infinite' }} />
            : <><CheckCircle size={15} /> Enregistrer</>}
        </button>
      </div>
    </div>
  )
}
