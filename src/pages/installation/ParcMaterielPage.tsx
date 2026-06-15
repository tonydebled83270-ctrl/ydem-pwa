import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import type { Equipement } from '@/types'
import { ChevronLeft, Plus, Loader, Trash2, Wrench, Layers, Wind, Zap, X, Check, Container } from 'lucide-react'
import { EquipementIllustration } from '@/components/installation/EquipementIllustration'

const TYPE_CFG: Record<string, { label: string; color: string; Icon: any }> = {
  conteneur:      { label: 'Conteneur',      color: '#3FA0D6', Icon: Container },
  compresseur:    { label: 'Compresseur',    color: '#3b82f6', Icon: Zap   },
  tremie:         { label: 'Trémie',         color: '#f59e0b', Icon: Layers },
  sableuse:       { label: 'Sableuse',       color: '#8b5cf6', Icon: Wrench },
  'depoussiéreur':{ label: 'Dépoussiéreur',  color: '#14b8a6', Icon: Wind  },
}

const TYPES = Object.keys(TYPE_CFG) as Equipement['type'][]

type Tab = Equipement['type'] | 'tous'

const EMPTY: Omit<Equipement, 'id' | 'created_at'> = {
  type: 'conteneur', nom: '', marque: null, modele: null,
  capacite_gnr: null, conso_ralenti: null,
  conso_1_sableuse: null, conso_2_sableuses: null,
  conso_3_sableuses: null, conso_4_sableuses: null,
  capacite_tremie: null, abrasif_type: null, debit_abrasif_kg_h: null,
  esp32_id: null, gpio_pin: null, volume_seau: null, seuil_alerte_pct: null,
}

function n(v: string): number | null { const x = parseFloat(v); return isNaN(x) ? null : x }
function s(v: string): string | null  { return v.trim() || null }

export default function ParcMaterielPage() {
  const navigate = useNavigate()
  const [equipements, setEquipements] = useState<Equipement[]>([])
  const [loading,     setLoading]     = useState(true)
  const [tab,         setTab]         = useState<Tab>('tous')
  const [showForm,    setShowForm]    = useState(false)
  const [form,        setForm]        = useState({ ...EMPTY })
  const [saving,      setSaving]      = useState(false)
  const [flash,       setFlash]       = useState('')

  async function load() {
    const { data } = await supabase.from('equipements').select('*').order('type').order('nom')
    setEquipements((data ?? []) as Equipement[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function showFlash(msg: string) { setFlash(msg); setTimeout(() => setFlash(''), 2500) }

  function set<K extends keyof typeof form>(k: K, v: typeof form[K]) {
    setForm(f => ({ ...f, [k]: v }))
  }

  async function save() {
    if (!form.nom.trim()) return
    setSaving(true)
    await supabase.from('equipements').insert({
      ...form,
      nom: form.nom.trim(),
    })
    setSaving(false)
    setShowForm(false)
    setForm({ ...EMPTY })
    showFlash(`${form.nom.trim()} ajouté.`)
    await load()
  }

  async function supprimer(id: string, nom: string) {
    if (!confirm(`Supprimer "${nom}" ?`)) return
    await supabase.from('equipements').delete().eq('id', id)
    showFlash(`${nom} supprimé.`)
    await load()
  }

  const liste = tab === 'tous' ? equipements : equipements.filter(e => e.type === tab)

  return (
    <div style={{ minHeight: '100svh', background: '#0f172a', color: '#fff', display: 'flex', flexDirection: 'column' }}>

      {flash && (
        <div style={{ position: 'fixed', top: '1rem', left: '50%', transform: 'translateX(-50%)', background: '#1e293b', color: '#fff', padding: '0.6rem 1.25rem', borderRadius: '0.65rem', fontSize: '0.85rem', fontWeight: 600, zIndex: 600, boxShadow: '0 4px 16px rgba(0,0,0,0.4)' }}>
          {flash}
        </div>
      )}

      <header style={{ background: '#1e293b', borderBottom: '1px solid #334155', padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0 }}>
          <ChevronLeft size={24} />
        </button>
        <span style={{ flex: 1, fontWeight: 700, fontSize: '1rem' }}>Parc matériel</span>
        <button onClick={() => setShowForm(true)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: '0.6rem', padding: '0.55rem 0.9rem', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer' }}>
          <Plus size={16} /> Ajouter
        </button>
      </header>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.35rem', padding: '0.75rem 1rem 0', overflowX: 'auto' }}>
        {(['tous', ...TYPES] as Tab[]).map(t => {
          const count = t === 'tous' ? equipements.length : equipements.filter(e => e.type === t).length
          const cfg   = t === 'tous' ? null : TYPE_CFG[t]
          return (
            <button key={t} onClick={() => setTab(t)}
              style={{
                flexShrink: 0, padding: '0.4rem 0.75rem', border: '1.5px solid',
                borderRadius: '999px', fontSize: '0.8rem', fontWeight: tab === t ? 700 : 400,
                background: tab === t ? (cfg?.color ?? '#3FA0D6') : '#1e293b',
                color: tab === t ? '#fff' : '#94a3b8',
                borderColor: tab === t ? (cfg?.color ?? '#3FA0D6') : '#334155',
                cursor: 'pointer',
              }}>
              {cfg ? cfg.label : 'Tous'} ({count})
            </button>
          )
        })}
      </div>

      <div style={{ flex: 1, padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>

        {/* Illustration visuelle du type sélectionné */}
        {tab !== 'tous' && (
          <EquipementIllustration type={tab as Equipement['type']} />
        )}

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
            <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: '#64748b' }} />
          </div>
        ) : liste.length === 0 ? (
          <div style={{ textAlign: 'center', paddingTop: '3rem', color: '#64748b' }}>
            <Wrench size={40} style={{ margin: '0 auto 0.75rem' }} />
            <p style={{ margin: 0 }}>Aucun équipement. Ajoutez votre matériel.</p>
          </div>
        ) : liste.map(eq => {
          const cfg = TYPE_CFG[eq.type]
          return (
            <div key={eq.id} style={{ background: '#1e293b', borderRadius: '0.75rem', padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem', border: '1px solid #334155' }}>
              <div style={{ width: 36, height: 36, borderRadius: '0.5rem', background: `${cfg.color}25`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <cfg.Icon size={18} color={cfg.color} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem' }}>{eq.nom}</p>
                <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>
                  {cfg.label}
                  {eq.marque ? ` · ${eq.marque}` : ''}
                  {eq.modele ? ` ${eq.modele}` : ''}
                  {eq.type === 'compresseur' && eq.capacite_gnr ? ` · ${eq.capacite_gnr} L GNR` : ''}
                  {eq.type === 'tremie' && eq.capacite_tremie ? ` · ${eq.capacite_tremie} kg` : ''}
                  {eq.type === 'sableuse' && eq.debit_abrasif_kg_h ? ` · ${eq.debit_abrasif_kg_h} kg/h` : ''}
                </p>
              </div>
              <button onClick={() => supprimer(eq.id, eq.nom)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', lineHeight: 0, padding: '0.25rem' }}>
                <Trash2 size={16} />
              </button>
            </div>
          )
        })}
      </div>

      {/* Formulaire ajout */}
      {showForm && (
        <>
          <div onClick={() => setShowForm(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200 }} />
          <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 210, background: '#1e293b', borderRadius: '1.25rem 1.25rem 0 0', padding: '1.25rem 1.25rem 2rem', maxHeight: '85svh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Nouvel équipement</h2>
              <button onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0 }}>
                <X size={20} />
              </button>
            </div>

            {/* Type */}
            <p style={{ margin: '0 0 0.4rem', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>Type</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem', marginBottom: '1rem' }}>
              {TYPES.map(t => {
                const c = TYPE_CFG[t]
                const sel = form.type === t
                return (
                  <button key={t} onClick={() => set('type', t)}
                    style={{ padding: '0.65rem', border: `2px solid ${sel ? c.color : '#334155'}`, borderRadius: '0.6rem', background: sel ? `${c.color}20` : 'transparent', color: sel ? c.color : '#64748b', fontWeight: sel ? 700 : 400, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                    <c.Icon size={16} /> {c.label}
                  </button>
                )
              })}
            </div>

            {/* Nom */}
            <label style={{ display: 'block', marginBottom: '0.75rem' }}>
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '0.3rem' }}>Nom *</span>
              <input value={form.nom} onChange={e => set('nom', e.target.value)} placeholder="ex: Atlas 900 #1" className="input"
                style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.65rem 0.75rem' }} />
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <label>
                <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '0.3rem' }}>Marque</span>
                <input value={form.marque ?? ''} onChange={e => set('marque', s(e.target.value))} className="input"
                  style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.65rem 0.75rem' }} />
              </label>
              <label>
                <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, display: 'block', marginBottom: '0.3rem' }}>Modèle</span>
                <input value={form.modele ?? ''} onChange={e => set('modele', s(e.target.value))} className="input"
                  style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.65rem 0.75rem' }} />
              </label>
            </div>

            {/* Champs spécifiques compresseur */}
            {form.type === 'compresseur' && (
              <>
                <p style={{ margin: '0.5rem 0 0.5rem', fontSize: '0.8rem', color: '#3b82f6', fontWeight: 700 }}>Paramètres GNR</p>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                  {[
                    { label: 'Capacité GNR (L)', key: 'capacite_gnr' as const },
                    { label: 'Conso. ralenti (L/h)', key: 'conso_ralenti' as const },
                    { label: 'Conso. 1 sableuse', key: 'conso_1_sableuse' as const },
                    { label: 'Conso. 2 sableuses', key: 'conso_2_sableuses' as const },
                    { label: 'Conso. 3 sableuses', key: 'conso_3_sableuses' as const },
                    { label: 'Conso. 4 sableuses', key: 'conso_4_sableuses' as const },
                  ].map(f => (
                    <label key={f.key}>
                      <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>{f.label}</span>
                      <input type="number" min="0" step="0.1"
                        value={form[f.key] ?? ''}
                        onChange={e => set(f.key, n(e.target.value))}
                        className="input"
                        style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                    </label>
                  ))}
                </div>
              </>
            )}

            {/* Champs spécifiques trémie */}
            {form.type === 'tremie' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <label>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>Capacité (kg)</span>
                  <input type="number" min="0" value={form.capacite_tremie ?? ''} onChange={e => set('capacite_tremie', n(e.target.value))} className="input"
                    style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                </label>
                <label>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>Type d'abrasif</span>
                  <input value={form.abrasif_type ?? ''} onChange={e => set('abrasif_type', s(e.target.value))} placeholder="garnet, corindon…" className="input"
                    style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                </label>
              </div>
            )}

            {/* Champs spécifiques sableuse */}
            {form.type === 'sableuse' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <label>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>Débit abrasif (kg/h)</span>
                  <input type="number" min="0" step="0.1" value={form.debit_abrasif_kg_h ?? ''} onChange={e => set('debit_abrasif_kg_h', n(e.target.value))} className="input"
                    style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                </label>
                <label>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>ID ESP32 BLE</span>
                  <input value={form.esp32_id ?? ''} onChange={e => set('esp32_id', s(e.target.value))} className="input"
                    style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                </label>
              </div>
            )}

            {/* Champs spécifiques dépoussiéreur */}
            {form.type === 'depoussiéreur' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <label>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>Volume seau (L)</span>
                  <input type="number" min="0" value={form.volume_seau ?? ''} onChange={e => set('volume_seau', n(e.target.value))} className="input"
                    style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                </label>
                <label>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8', display: 'block', marginBottom: '0.25rem' }}>Seuil alerte (%)</span>
                  <input type="number" min="0" max="100" value={form.seuil_alerte_pct ?? ''} onChange={e => set('seuil_alerte_pct', n(e.target.value))} className="input"
                    style={{ width: '100%', background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.55rem 0.65rem' }} />
                </label>
              </div>
            )}

            <button onClick={save} disabled={saving || !form.nom.trim()}
              style={{ width: '100%', padding: '1rem', borderRadius: '0.75rem', background: '#3FA0D6', color: '#fff', border: 'none', fontWeight: 700, fontSize: '1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '0.5rem', minHeight: '60px', opacity: !form.nom.trim() ? 0.5 : 1 }}>
              {saving ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={18} />}
              Enregistrer
            </button>
          </div>
        </>
      )}

      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
