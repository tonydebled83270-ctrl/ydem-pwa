import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import type { Equipement, Worksite } from '@/types'
import { ChevronLeft, Plus, X, Check, Loader, Wrench, Layers, Zap, Wind, AlertTriangle } from 'lucide-react'

/* ─── Couleurs type ─────────────────────────────────────────── */
const TYPE_CFG: Record<string, { label: string; color: string; bg: string; Icon: any }> = {
  compresseur:     { label: 'Compresseur',   color: '#3b82f6', bg: '#eff6ff', Icon: Zap    },
  tremie:          { label: 'Trémie',        color: '#d97706', bg: '#fef3c7', Icon: Layers  },
  sableuse:        { label: 'Sableuse',      color: '#7c3aed', bg: '#f5f3ff', Icon: Wrench  },
  'depoussiéreur': { label: 'Dépoussiéreur', color: '#0d9488', bg: '#f0fdfa', Icon: Wind   },
}

/* ─── Photo par équipement ──────────────────────────────────── */
function getImg(eq: Equipement): string {
  if (eq.type === 'tremie')          return '/images/installation/tremie-inox.png'
  if (eq.type === 'sableuse')        return '/images/installation/sableuse-clemco.png'
  if (eq.type === 'depoussiéreur')   return '/images/installation/depoussiereur-22kw.png'
  const n = (eq.nom ?? '').toLowerCase()
  if (n.includes('compair'))         return '/images/installation/compresseur-compair.png'
  if (n.includes('10/105') || n.includes('10-105')) return '/images/installation/compresseur-10-105.png'
  return '/images/installation/compresseur-12-235.png'
}

/* ─── Couleur jauge ─────────────────────────────────────────── */
function gColor(pct: number) {
  return pct > 40 ? '#16a34a' : pct > 20 ? '#f59e0b' : '#ef4444'
}

/* ─── Types ─────────────────────────────────────────────────── */
interface EquipSlot {
  equipement_id:           string
  compresseur_eq_id:       string | null
  tremie_eq_id:            string | null
  depoussiéreur_eq_id:     string | null
  niveau_gnr_depart:       string
  quantite_abrasif_depart: string
  eq: Equipement
}

function toNum(v: string): number | null {
  const x = parseFloat(v); return isNaN(x) ? null : x
}

/* ─── Composant jauge slider ────────────────────────────────── */
function Gauge({ label, unit, value, max, step = 10, onChange }: {
  label: string; unit: string; value: string; max: number; step?: number; onChange: (v: string) => void
}) {
  const val = parseFloat(value) || 0
  const pct = max > 0 ? Math.min(100, Math.round((val / max) * 100)) : 0
  const col = gColor(pct)

  return (
    <div style={{ padding: '0 2px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 6 }}>
        <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>{label}</span>
        <div style={{ textAlign: 'right', lineHeight: 1 }}>
          <span style={{ fontSize: '1.9rem', fontWeight: 900, color: col }}>{Math.round(val)}</span>
          <span style={{ fontSize: '0.8rem', color: '#94a3b8', marginLeft: 4 }}>{unit}</span>
          <span style={{ fontSize: '0.7rem', color: col, marginLeft: 8, fontWeight: 700 }}>({pct} %)</span>
        </div>
      </div>

      {/* Barre de niveau */}
      <div style={{ height: 10, background: '#e2e8f0', borderRadius: 5, overflow: 'hidden', marginBottom: 10 }}>
        <div style={{
          height: '100%', width: `${pct}%`,
          background: `linear-gradient(90deg, ${col}bb, ${col})`,
          borderRadius: 5, transition: 'width 0.15s ease',
        }} />
      </div>

      {/* Slider */}
      <input
        type="range" min={0} max={max} step={step} value={val}
        onChange={e => onChange(e.target.value)}
        className="ydem-gauge"
        style={{ width: '100%', accentColor: col }}
      />

      {/* Bornes */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.65rem', color: '#94a3b8', marginTop: 2 }}>
        <span>0</span><span>{max} {unit}</span>
      </div>
    </div>
  )
}

/* ════════════════ PAGE PRINCIPALE ════════════════ */
export default function CreateInstallationPage() {
  const navigate  = useNavigate()
  const { user }  = useAuth()

  const [worksites,   setWorksites]   = useState<Worksite[]>([])
  const [catalogue,   setCatalogue]   = useState<Equipement[]>([])
  const [loadingData, setLoadingData] = useState(true)
  const [saving,      setSaving]      = useState(false)
  const [saveError,   setSaveError]   = useState<string | null>(null)
  const [showPicker,  setShowPicker]  = useState(false)

  const [worksiteId, setWorksiteId] = useState('')
  const [nom,        setNom]        = useState('Conteneur principal')
  const [slots,      setSlots]      = useState<EquipSlot[]>([])

  useEffect(() => {
    async function load() {
      const [{ data: ws }, { data: eq }, { data: profile }] = await Promise.all([
        supabase.from('worksites').select('id,name').neq('status', 'termine').order('name'),
        supabase.from('equipements').select('*').order('type').order('nom'),
        user?.id
          ? supabase.from('users').select('current_worksite_id').eq('id', user.id).maybeSingle()
          : Promise.resolve({ data: null }),
      ])
      setWorksites((ws ?? []) as Worksite[])
      setCatalogue((eq ?? []) as Equipement[])
      if (profile?.current_worksite_id) setWorksiteId(profile.current_worksite_id)
      setLoadingData(false)
    }
    load()
  }, [user?.id])

  function addSlot(eq: Equipement) {
    if (slots.some(s => s.equipement_id === eq.id)) return
    setSlots(prev => [...prev, {
      equipement_id:           eq.id,
      compresseur_eq_id:       null,
      tremie_eq_id:            null,
      depoussiéreur_eq_id:     null,
      niveau_gnr_depart:       String(eq.capacite_gnr    ?? 0),
      quantite_abrasif_depart: String(eq.capacite_tremie ?? 0),
      eq,
    }])
    setShowPicker(false)
  }

  function removeSlot(id: string) {
    setSlots(prev => prev.filter(s => s.equipement_id !== id))
  }

  function patch(id: string, p: Partial<EquipSlot>) {
    setSlots(prev => prev.map(s => s.equipement_id === id ? { ...s, ...p } : s))
  }

  const compresseurs        = slots.filter(s => s.eq.type === 'compresseur')
  const tremies             = slots.filter(s => s.eq.type === 'tremie')
  const depoussiéreurs      = slots.filter(s => s.eq.type === 'depoussiéreur')
  const sableuses           = slots.filter(s => s.eq.type === 'sableuse')
  const sableuseSansTremie  = sableuses.filter(s => !s.tremie_eq_id && tremies.length > 0)
  const peutCreer           = worksiteId && nom.trim() && slots.length > 0 && sableuseSansTremie.length === 0

  /* Raisons pour lesquelles le bouton est grisé */
  const raisonsBloquees: string[] = []
  if (!worksiteId)                      raisonsBloquees.push('Sélectionne un chantier')
  if (!nom.trim())                      raisonsBloquees.push("Donne un nom à l'installation")
  if (slots.length === 0)               raisonsBloquees.push('Ajoute au moins un équipement')
  if (sableuseSansTremie.length > 0)    raisonsBloquees.push(`${sableuseSansTremie.length} sableuse(s) sans trémie assignée`)

  async function creer() {
    if (!peutCreer) return
    setSaving(true); setSaveError(null)

    /* 1. Créer l'installation */
    const { data: inst, error: instErr } = await supabase
      .from('installations')
      .insert({ chantier_id: worksiteId, nom: nom.trim(), date_debut: new Date().toISOString().slice(0, 10), statut: 'actif' })
      .select().single()

    if (instErr || !inst) {
      setSaveError(`Erreur création installation : ${instErr?.message ?? 'réponse vide'} (code ${instErr?.code ?? '?'})`)
      setSaving(false); return
    }

    /* 2. Insérer les équipements */
    const ieMap = new Map<string, string>()
    for (const slot of slots) {
      const { data: ie, error: ieErr } = await supabase
        .from('installation_equipements')
        .insert({
          installation_id:         inst.id,
          equipement_id:           slot.equipement_id,
          niveau_gnr_depart:       toNum(slot.niveau_gnr_depart),
          quantite_abrasif_depart: toNum(slot.quantite_abrasif_depart),
          heure_chargement:        new Date().toISOString(),
        })
        .select('id').single()
      if (ieErr || !ie) {
        setSaveError(`Erreur équipement "${slot.eq.nom}" : ${ieErr?.message ?? 'réponse vide'}`)
        setSaving(false); return
      }
      ieMap.set(slot.equipement_id, ie.id)
    }

    /* 3. Liens compresseur/trémie par sableuse (ignorer l'erreur depoussiéreur_ie_id si colonne absente) */
    for (const slot of sableuses) {
      const ieId       = ieMap.get(slot.equipement_id)
      const cmpIeId    = slot.compresseur_eq_id  ? (ieMap.get(slot.compresseur_eq_id)  ?? null) : null
      const tremieIeId = slot.tremie_eq_id        ? (ieMap.get(slot.tremie_eq_id)        ?? null) : null
      if (ieId) {
        await supabase.from('installation_equipements')
          .update({ compresseur_ie_id: cmpIeId, tremie_ie_id: tremieIeId })
          .eq('id', ieId)
      }
    }

    /* 4. Vérification : peut-on retrouver l'installation tout de suite ? */
    const { data: check, error: checkErr } = await supabase
      .from('installations').select('id, statut')
      .eq('id', inst.id).maybeSingle()

    if (!check) {
      setSaveError(`Installation créée (id: ${inst.id.slice(0,8)}…) mais introuvable en lecture : ${checkErr?.message ?? 'vide'}. Essayez d'actualiser.`)
      setSaving(false); return
    }

    /* 5. Mémoriser le chantier et naviguer */
    localStorage.setItem('ydem_active_worksite', worksiteId)
    if (user?.id) {
      supabase.from('users').update({ current_worksite_id: worksiteId }).eq('id', user.id).then(() => {})
    }

    setSaving(false)
    navigate(`/chef/installation/vue?wsid=${worksiteId}&inst=${inst.id}`)
  }

  /* ─── Chargement ─── */
  if (loadingData) return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.85rem' }}>Chargement…</p>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  /* ─── Styles slider ─── */
  const SLIDER_CSS = `
    .ydem-gauge{-webkit-appearance:none;appearance:none;height:4px;background:transparent;cursor:pointer;outline:none;}
    .ydem-gauge::-webkit-slider-thumb{-webkit-appearance:none;width:24px;height:24px;border-radius:50%;background:#fff;border:2.5px solid #3FA0D6;box-shadow:0 2px 8px rgba(0,0,0,0.18);cursor:grab;transition:transform .1s;}
    .ydem-gauge::-webkit-slider-thumb:active{transform:scale(1.15);cursor:grabbing;}
    .ydem-gauge::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#fff;border:2.5px solid #3FA0D6;box-shadow:0 2px 8px rgba(0,0,0,0.18);cursor:grab;}
    @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
  `

  const SEL = {
    width: '100%', padding: '0.65rem 0.85rem', border: '1.5px solid #d1dde8',
    borderRadius: '0.65rem', fontSize: '0.9rem', background: '#fff',
    color: '#1a2a3a', outline: 'none', fontFamily: 'inherit',
  } as const

  return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', display: 'flex', flexDirection: 'column', fontFamily: 'system-ui,-apple-system,sans-serif' }}>
      <style>{SLIDER_CSS}</style>

      {/* ── Header ── */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 16px', display: 'flex', alignItems: 'center', gap: 10, position: 'sticky', top: 0, zIndex: 10, boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0, padding: 4 }}>
          <ChevronLeft size={24} />
        </button>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Nouvelle installation</p>
          <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8' }}>Compose ta chaîne de sablage</p>
        </div>
        <button onClick={() => setShowPicker(true)}
          style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
          <Plus size={15} /> Ajouter
        </button>
      </header>

      {/* ── Contenu ── */}
      {/* padding-bottom = bottom-nav (4.5rem) + bouton créer (~90px) */}
      <div style={{ flex: 1, padding: '14px 16px 180px', display: 'flex', flexDirection: 'column', gap: 12 }}>

        {/* Chantier + Nom */}
        <div style={{ background: '#fff', borderRadius: 14, border: '1.5px solid #e2e8f0', padding: '14px 16px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
          <p style={{ margin: '0 0 5px', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Chantier</p>
          <select value={worksiteId} onChange={e => setWorksiteId(e.target.value)} style={{ ...SEL, marginBottom: 12 }}>
            <option value="">Sélectionner un chantier…</option>
            {worksites.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
          <p style={{ margin: '0 0 5px', fontSize: '0.7rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Nom de l'installation</p>
          <input value={nom} onChange={e => setNom(e.target.value)} placeholder="ex: Conteneur Sud"
            style={{ ...SEL, width: '100%' }} />
        </div>

        {/* Équipements */}
        {slots.length === 0 ? (
          <div style={{ background: '#fff', borderRadius: 14, border: '2px dashed #e2e8f0', padding: '2.5rem 1.5rem', textAlign: 'center' }}>
            <Plus size={32} color="#d1dde8" style={{ margin: '0 auto 8px' }} />
            <p style={{ margin: '0 0 4px', fontWeight: 700, color: '#94a3b8' }}>Aucun équipement</p>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#b0bec9' }}>Appuie sur « Ajouter » pour composer ta chaîne.</p>
          </div>
        ) : slots.map(slot => {
          const cfg = TYPE_CFG[slot.eq.type] ?? TYPE_CFG['compresseur']
          const img = getImg(slot.eq)
          const gnrMax    = slot.eq.capacite_gnr    ?? 500
          const abrasifMax= slot.eq.capacite_tremie ?? 2500

          return (
            <div key={slot.equipement_id} style={{ background: '#fff', borderRadius: 14, border: '1.5px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>

              {/* Photo */}
              <div style={{ height: slot.eq.type === 'sableuse' ? 260 : 300, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9', position: 'relative' }}>
                <img src={img} alt={slot.eq.nom}
                  style={{ width: '100%', height: '100%', objectFit: 'contain', padding: slot.eq.type === 'compresseur' ? '16px 32px' : '12px 20px' }} />
                {/* Badge type */}
                <span style={{
                  position: 'absolute', top: 10, left: 12,
                  background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.color}40`,
                  borderRadius: 6, padding: '3px 9px', fontSize: '0.68rem', fontWeight: 800,
                  display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  <cfg.Icon size={10} /> {cfg.label}
                </span>
                {/* Bouton supprimer */}
                <button onClick={() => removeSlot(slot.equipement_id)}
                  style={{ position: 'absolute', top: 8, right: 8, background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: '50%', width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 1px 4px rgba(0,0,0,0.1)' }}>
                  <X size={14} color="#64748b" />
                </button>
              </div>

              {/* Infos + contrôles */}
              <div style={{ padding: '12px 16px 14px' }}>

                {/* Nom */}
                <p style={{ margin: '0 0 12px', fontWeight: 800, fontSize: '0.92rem', color: '#0f172a' }}>
                  {slot.eq.nom}
                  {slot.eq.marque ? <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.78rem' }}> · {slot.eq.marque}{slot.eq.modele ? ` ${slot.eq.modele}` : ''}</span> : null}
                </p>

                {/* Compresseur → jauge GNR */}
                {slot.eq.type === 'compresseur' && (
                  <Gauge
                    label="Niveau GNR de départ"
                    unit="L" value={slot.niveau_gnr_depart}
                    max={gnrMax} step={5}
                    onChange={v => patch(slot.equipement_id, { niveau_gnr_depart: v })}
                  />
                )}

                {/* Trémie → jauge abrasif */}
                {slot.eq.type === 'tremie' && (
                  <Gauge
                    label="Abrasif de départ"
                    unit="kg" value={slot.quantite_abrasif_depart}
                    max={abrasifMax} step={50}
                    onChange={v => patch(slot.equipement_id, { quantite_abrasif_depart: v })}
                  />
                )}

                {/* Sableuse → assignation */}
                {slot.eq.type === 'sableuse' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

                    {/* Compresseur */}
                    <div>
                      <p style={{ margin: '0 0 5px', fontSize: '0.7rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.06em' }}>⚡ Compresseur</p>
                      {compresseurs.length > 0 ? (
                        <select value={slot.compresseur_eq_id ?? ''} onChange={e => patch(slot.equipement_id, { compresseur_eq_id: e.target.value || null })} style={SEL}>
                          <option value="">— non assigné —</option>
                          {compresseurs.map(c => <option key={c.equipement_id} value={c.equipement_id}>{c.eq.nom}</option>)}
                        </select>
                      ) : (
                        <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>Ajoute un compresseur dans la liste.</p>
                      )}
                    </div>

                    {/* Trémie */}
                    <div>
                      <p style={{ margin: '0 0 5px', fontSize: '0.7rem', fontWeight: 700, color: !slot.tremie_eq_id && tremies.length > 0 ? '#d97706' : '#d97706', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        ◉ Trémie {!slot.tremie_eq_id && tremies.length > 0 ? '⚠ obligatoire' : ''}
                      </p>
                      {tremies.length > 0 ? (
                        <select value={slot.tremie_eq_id ?? ''} onChange={e => patch(slot.equipement_id, { tremie_eq_id: e.target.value || null })}
                          style={{ ...SEL, borderColor: !slot.tremie_eq_id ? '#fcd34d' : '#d1dde8', background: !slot.tremie_eq_id ? '#fffbeb' : '#fff' }}>
                          <option value="">— choisir la trémie —</option>
                          {tremies.map(t => <option key={t.equipement_id} value={t.equipement_id}>{t.eq.nom}</option>)}
                        </select>
                      ) : (
                        <p style={{ margin: 0, fontSize: '0.78rem', color: '#f59e0b', fontWeight: 600 }}>Ajoute d'abord une trémie dans la liste.</p>
                      )}
                    </div>

                    {/* Dépoussiéreur */}
                    <div>
                      <p style={{ margin: '0 0 5px', fontSize: '0.7rem', fontWeight: 700, color: '#0d9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>🌀 Dépoussiéreur</p>
                      {depoussiéreurs.length > 0 ? (
                        <select value={slot.depoussiéreur_eq_id ?? ''} onChange={e => patch(slot.equipement_id, { depoussiéreur_eq_id: e.target.value || null })} style={SEL}>
                          <option value="">— non assigné —</option>
                          {depoussiéreurs.map(d => <option key={d.equipement_id} value={d.equipement_id}>{d.eq.nom}</option>)}
                        </select>
                      ) : (
                        <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>Ajoute un dépoussiéreur dans la liste.</p>
                      )}
                    </div>

                  </div>
                )}

                {/* Dépoussiéreur → rien à saisir */}
                {slot.eq.type === 'depoussiéreur' && (
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>Filtration — aucune saisie requise.</p>
                )}
              </div>
            </div>
          )
        })}

        {/* Avertissement sableuses sans trémie */}
        {sableuseSansTremie.length > 0 && (
          <div style={{ display: 'flex', gap: 10, background: '#fffbeb', border: '1.5px solid #fcd34d', borderRadius: 12, padding: '12px 14px' }}>
            <AlertTriangle size={17} color="#d97706" style={{ flexShrink: 0, marginTop: 1 }} />
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#92400e', fontWeight: 600, lineHeight: 1.5 }}>
              {sableuseSansTremie.map(s => s.eq.nom).join(', ')} — trémie non assignée.
              Le calcul de la consommation d'abrasif ne fonctionnera pas sans assignation.
            </p>
          </div>
        )}

        {/* Erreur */}
        {saveError && (
          <div style={{ background: '#fef2f2', border: '1.5px solid #fca5a5', borderRadius: 12, padding: '12px 14px' }}>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#dc2626', fontWeight: 600 }}>{saveError}</p>
          </div>
        )}
      </div>

      {/* ── Picker équipements ── */}
      {showPicker && (
        <>
          <div onClick={() => setShowPicker(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 200 }} />
          <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 210, background: '#fff', borderRadius: '18px 18px 0 0', padding: '16px 16px 28px', maxHeight: '75svh', overflowY: 'auto', boxShadow: '0 -8px 40px rgba(0,0,0,0.18)' }}>
            <div style={{ width: 36, height: 4, background: '#e2e8f0', borderRadius: 2, margin: '0 auto 16px' }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>Choisir un équipement</h3>
              <button onClick={() => setShowPicker(false)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <X size={14} color="#64748b" />
              </button>
            </div>

            {catalogue.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                <p style={{ margin: '0 0 12px' }}>Aucun équipement dans le catalogue.</p>
                <button onClick={() => navigate('/chef/installation/parc')}
                  style={{ background: '#3FA0D6', border: 'none', color: '#fff', borderRadius: 8, padding: '10px 18px', cursor: 'pointer', fontWeight: 700, fontSize: '0.88rem' }}>
                  Gérer le parc matériel
                </button>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {catalogue.map(eq => {
                  const cfg   = TYPE_CFG[eq.type] ?? { label: eq.type, color: '#64748b', bg: '#f1f5f9', Icon: Wrench }
                  const added = slots.some(s => s.equipement_id === eq.id)
                  return (
                    <button key={eq.id} onClick={() => !added && addSlot(eq)} disabled={added}
                      style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'stretch',
                        background: added ? '#f8fafc' : '#fff',
                        border: `1.5px solid ${added ? '#e2e8f0' : cfg.color + '50'}`,
                        borderRadius: 12, overflow: 'hidden',
                        cursor: added ? 'default' : 'pointer', opacity: added ? 0.5 : 1,
                        padding: 0, textAlign: 'left',
                        boxShadow: added ? 'none' : '0 2px 8px rgba(0,0,0,0.07)',
                      }}>
                      {/* Grande photo centrée */}
                      <div style={{ height: 130, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1px solid ${cfg.color}20` }}>
                        <img src={getImg(eq)} alt={eq.nom}
                          style={{ width: '100%', height: '100%', objectFit: 'contain', padding: eq.type === 'compresseur' ? '10px 14px' : '8px 12px' }} />
                      </div>
                      {/* Infos + bouton */}
                      <div style={{ padding: '10px 10px 12px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: cfg.bg, color: cfg.color, borderRadius: 4, padding: '2px 7px', fontSize: '0.63rem', fontWeight: 800, marginBottom: 5 }}>
                          <cfg.Icon size={9} /> {cfg.label}
                        </span>
                        <p style={{ margin: '0 0 2px', fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', lineHeight: 1.3 }}>{eq.nom}</p>
                        <p style={{ margin: '0 0 10px', fontSize: '0.68rem', color: '#94a3b8' }}>
                          {eq.marque ?? ''}
                          {eq.type === 'compresseur' && eq.capacite_gnr ? ` · ${eq.capacite_gnr} L` : ''}
                          {eq.type === 'tremie' && eq.capacite_tremie ? ` · ${eq.capacite_tremie} kg` : ''}
                        </p>
                        <div style={{
                          width: '100%', padding: '7px 0', borderRadius: 7, textAlign: 'center',
                          background: added ? '#e2e8f0' : cfg.color,
                          color: added ? '#94a3b8' : '#fff',
                          fontSize: '0.78rem', fontWeight: 700,
                        }}>
                          {added ? 'Déjà ajouté' : '+ Ajouter'}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Bouton Créer — fixe en bas, au-dessus de la bottom-nav (4.5rem = 72px) ── */}
      <div style={{ position: 'fixed', bottom: '4.5rem', left: 0, right: 0, background: '#fff', borderTop: '1px solid #e2e8f0', boxShadow: '0 -4px 16px rgba(0,0,0,0.08)', zIndex: 110 }}>
        {/* Raisons bloquantes */}
        {!peutCreer && raisonsBloquees.length > 0 && (
          <div style={{ padding: '8px 16px 0', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {raisonsBloquees.map(r => (
              <span key={r} style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#fff7ed', border: '1px solid #fed7aa', color: '#c2410c', borderRadius: 6, padding: '3px 9px', fontSize: '0.7rem', fontWeight: 700 }}>
                <AlertTriangle size={11} /> {r}
              </span>
            ))}
          </div>
        )}
        <div style={{ padding: '10px 16px 14px' }}>
          <button onClick={creer} disabled={saving || !peutCreer}
            style={{
              width: '100%', padding: '14px', borderRadius: 12,
              background: peutCreer ? '#3FA0D6' : '#e2e8f0',
              color: peutCreer ? '#fff' : '#94a3b8',
              border: 'none', fontWeight: 800, fontSize: '1rem', cursor: peutCreer ? 'pointer' : 'not-allowed',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52,
              transition: 'background 0.2s',
            }}>
            {saving
              ? <><Loader size={20} style={{ animation: 'spin 1s linear infinite' }} /> Création en cours…</>
              : <><Check size={20} /> {peutCreer ? "Créer l'installation" : 'Complète les champs requis'}</>
            }
          </button>
        </div>
      </div>
    </div>
  )
}
