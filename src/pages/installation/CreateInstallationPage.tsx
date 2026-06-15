import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import type { Equipement, Worksite } from '@/types'
import { ChevronLeft, Plus, X, Check, Loader, Wrench, Layers, Zap, Wind, ChevronDown } from 'lucide-react'

const TYPE_CFG: Record<string, { label: string; color: string; Icon: any }> = {
  compresseur:    { label: 'Compresseur',   color: '#3b82f6', Icon: Zap    },
  tremie:         { label: 'Trémie',        color: '#f59e0b', Icon: Layers  },
  sableuse:       { label: 'Sableuse',      color: '#8b5cf6', Icon: Wrench  },
  'depoussiéreur':{ label: 'Dépoussiéreur', color: '#14b8a6', Icon: Wind   },
}

interface EquipSlot {
  equipement_id: string
  equipement_parent_id: string | null  /* parent dans cette installation */
  niveau_gnr_depart: string
  quantite_abrasif_depart: string
  eq: Equipement
}

function inp(v: string): number | null { const x = parseFloat(v); return isNaN(x) ? null : x }

export default function CreateInstallationPage() {
  const navigate = useNavigate()
  const { user }  = useAuth()

  const [worksites,  setWorksites]  = useState<Worksite[]>([])
  const [equipements,setEquipements]= useState<Equipement[]>([])
  const [loading,    setLoading]    = useState(true)
  const [saving,     setSaving]     = useState(false)

  /* Formulaire */
  const [worksiteId, setWorksiteId] = useState('')
  const [nom,        setNom]        = useState('Conteneur principal')
  const [slots,      setSlots]      = useState<EquipSlot[]>([])
  const [showPicker, setShowPicker] = useState(false)

  useEffect(() => {
    async function load() {
      const [{ data: ws }, { data: eq }, { data: profile }] = await Promise.all([
        supabase.from('worksites').select('id,name').neq('status','termine').order('name'),
        supabase.from('equipements').select('*').order('type').order('nom'),
        user?.id ? supabase.from('users').select('current_worksite_id').eq('id', user.id).maybeSingle() : Promise.resolve({ data: null }),
      ])
      setWorksites((ws ?? []) as Worksite[])
      setEquipements((eq ?? []) as Equipement[])
      if (profile?.current_worksite_id) setWorksiteId(profile.current_worksite_id)
      setLoading(false)
    }
    load()
  }, [user?.id])

  function addSlot(eq: Equipement) {
    if (slots.some(s => s.equipement_id === eq.id)) return
    setSlots(prev => [...prev, {
      equipement_id: eq.id,
      equipement_parent_id: null,
      niveau_gnr_depart: eq.capacite_gnr ? String(eq.capacite_gnr) : '',
      quantite_abrasif_depart: eq.capacite_tremie ? String(eq.capacite_tremie) : '',
      eq,
    }])
    setShowPicker(false)
  }

  function removeSlot(id: string) { setSlots(prev => prev.filter(s => s.equipement_id !== id)) }

  function updateSlot(id: string, patch: Partial<EquipSlot>) {
    setSlots(prev => prev.map(s => s.equipement_id === id ? { ...s, ...patch } : s))
  }

  async function creer() {
    if (!worksiteId || !nom.trim() || slots.length === 0) return
    setSaving(true)

    /* 1. Créer l'installation */
    const { data: inst, error } = await supabase.from('installations').insert({
      chantier_id: worksiteId,
      nom: nom.trim(),
      date_debut: new Date().toISOString().slice(0, 10),
      statut: 'actif',
    }).select().single()

    if (error || !inst) { setSaving(false); return }

    /* 2. Ajouter les équipements */
    for (const slot of slots) {
      await supabase.from('installation_equipements').insert({
        installation_id:         inst.id,
        equipement_id:           slot.equipement_id,
        equipement_parent_id:    slot.equipement_parent_id || null,
        niveau_gnr_depart:       inp(slot.niveau_gnr_depart),
        quantite_abrasif_depart: inp(slot.quantite_abrasif_depart),
        heure_chargement:        new Date().toISOString(),
      })
    }

    setSaving(false)
    navigate('/chef/installation')
  }

  const compresseurs = slots.filter(s => s.eq.type === 'compresseur')

  if (loading) return (
    <div style={{ minHeight: '100svh', background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: '#64748b' }} />
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  return (
    <div style={{ minHeight: '100svh', background: '#0f172a', color: '#fff', display: 'flex', flexDirection: 'column' }}>

      <header style={{ background: '#1e293b', borderBottom: '1px solid #334155', padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0 }}>
          <ChevronLeft size={24} />
        </button>
        <span style={{ flex: 1, fontWeight: 700, fontSize: '1rem' }}>Nouvelle installation</span>
      </header>

      <div style={{ flex: 1, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1.25rem', paddingBottom: '7rem' }}>

        {/* Chantier */}
        <section>
          <p style={{ margin: '0 0 0.4rem', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Chantier</p>
          <select value={worksiteId} onChange={e => setWorksiteId(e.target.value)}
            style={{ width: '100%', background: '#1e293b', border: '1.5px solid #334155', color: worksiteId ? '#fff' : '#64748b', borderRadius: '0.65rem', padding: '0.85rem 1rem', fontSize: '1rem', appearance: 'auto', minHeight: '60px' }}>
            <option value="">Sélectionner un chantier…</option>
            {worksites.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </section>

        {/* Nom */}
        <section>
          <p style={{ margin: '0 0 0.4rem', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Nom de l'installation</p>
          <input value={nom} onChange={e => setNom(e.target.value)} placeholder="ex: Conteneur Sud"
            style={{ width: '100%', background: '#1e293b', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.65rem', padding: '0.85rem 1rem', fontSize: '1rem', minHeight: '60px' }} />
        </section>

        {/* Équipements */}
        <section>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Équipements ({slots.length})</p>
            <button onClick={() => setShowPicker(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: '0.55rem', padding: '0.45rem 0.75rem', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
              <Plus size={15} /> Ajouter
            </button>
          </div>

          {slots.length === 0 ? (
            <div style={{ background: '#1e293b', border: '1.5px dashed #334155', borderRadius: '0.75rem', padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>
              <p style={{ margin: 0, fontSize: '0.9rem' }}>Aucun équipement. Ajoutez depuis le parc matériel.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {slots.map(slot => {
                const cfg = TYPE_CFG[slot.eq.type]
                return (
                  <div key={slot.equipement_id} style={{ background: '#1e293b', border: '1.5px solid #334155', borderRadius: '0.85rem', padding: '0.85rem 1rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
                      <div style={{ width: 32, height: 32, borderRadius: '0.45rem', background: `${cfg.color}25`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <cfg.Icon size={16} color={cfg.color} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem' }}>{slot.eq.nom}</p>
                        <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>{cfg.label}</p>
                      </div>
                      <button onClick={() => removeSlot(slot.equipement_id)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#475569', lineHeight: 0 }}>
                        <X size={18} />
                      </button>
                    </div>

                    {/* Niveau de départ GNR */}
                    {slot.eq.type === 'compresseur' && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{ fontSize: '0.82rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>GNR départ (L) :</span>
                        <input type="number" min="0"
                          value={slot.niveau_gnr_depart}
                          onChange={e => updateSlot(slot.equipement_id, { niveau_gnr_depart: e.target.value })}
                          style={{ flex: 1, background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.5rem', padding: '0.55rem 0.7rem', fontSize: '1rem', textAlign: 'center', fontWeight: 700 }} />
                        <span style={{ fontSize: '0.82rem', color: '#64748b' }}>L</span>
                      </label>
                    )}

                    {/* Quantité abrasif départ */}
                    {slot.eq.type === 'tremie' && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{ fontSize: '0.82rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>Abrasif départ (kg) :</span>
                        <input type="number" min="0"
                          value={slot.quantite_abrasif_depart}
                          onChange={e => updateSlot(slot.equipement_id, { quantite_abrasif_depart: e.target.value })}
                          style={{ flex: 1, background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.5rem', padding: '0.55rem 0.7rem', fontSize: '1rem', textAlign: 'center', fontWeight: 700 }} />
                        <span style={{ fontSize: '0.82rem', color: '#64748b' }}>kg</span>
                      </label>
                    )}

                    {/* Parent (sableuse → compresseur) */}
                    {slot.eq.type === 'sableuse' && compresseurs.length > 0 && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <span style={{ fontSize: '0.82rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>Compresseur :</span>
                        <select value={slot.equipement_parent_id ?? ''}
                          onChange={e => updateSlot(slot.equipement_id, { equipement_parent_id: e.target.value || null })}
                          style={{ flex: 1, background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.5rem', padding: '0.55rem 0.7rem', fontSize: '0.85rem', appearance: 'auto' }}>
                          <option value="">Non assigné</option>
                          {compresseurs.map(c => <option key={c.equipement_id} value={c.equipement_id}>{c.eq.nom}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Picker équipements */}
      {showPicker && (
        <>
          <div onClick={() => setShowPicker(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 200 }} />
          <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 210, background: '#1e293b', borderRadius: '1.25rem 1.25rem 0 0', padding: '1rem 1rem 2rem', maxHeight: '70svh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>Choisir un équipement</h3>
              <button onClick={() => setShowPicker(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0 }}>
                <X size={20} />
              </button>
            </div>
            {equipements.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                <p style={{ margin: '0 0 1rem' }}>Aucun équipement dans le parc.</p>
                <button onClick={() => navigate('/chef/installation/parc')}
                  style={{ background: '#3FA0D6', border: 'none', color: '#fff', borderRadius: '0.6rem', padding: '0.65rem 1rem', cursor: 'pointer', fontWeight: 700 }}>
                  Gérer le parc matériel
                </button>
              </div>
            ) : equipements.map(eq => {
              const cfg    = TYPE_CFG[eq.type]
              const added  = slots.some(s => s.equipement_id === eq.id)
              return (
                <button key={eq.id} onClick={() => !added && addSlot(eq)} disabled={added}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.85rem 0.75rem', background: added ? '#0f172a' : 'transparent', border: 'none', borderBottom: '1px solid #334155', cursor: added ? 'default' : 'pointer', opacity: added ? 0.4 : 1 }}>
                  <div style={{ width: 32, height: 32, borderRadius: '0.45rem', background: `${cfg.color}25`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <cfg.Icon size={16} color={cfg.color} />
                  </div>
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <p style={{ margin: 0, color: '#fff', fontWeight: 600, fontSize: '0.9rem' }}>{eq.nom}</p>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '0.75rem' }}>{cfg.label}{eq.marque ? ` · ${eq.marque}` : ''}</p>
                  </div>
                  {added && <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Déjà ajouté</span>}
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* Bouton valider fixe */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, padding: '1rem', background: '#0f172a', borderTop: '1px solid #1e293b' }}>
        <button onClick={creer} disabled={saving || !worksiteId || !nom.trim() || slots.length === 0}
          style={{ width: '100%', padding: '1.1rem', borderRadius: '0.85rem', background: '#3FA0D6', color: '#fff', border: 'none', fontWeight: 800, fontSize: '1.05rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', minHeight: '64px', opacity: (!worksiteId || !nom.trim() || slots.length === 0) ? 0.4 : 1 }}>
          {saving ? <Loader size={20} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={20} />}
          Créer l'installation
        </button>
      </div>

      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
