import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import type { InstallationEquipement } from '@/types'
import { Play, Loader, Fuel, Package, Sun, ChevronLeft } from 'lucide-react'

function gColor(pct: number) {
  return pct > 40 ? '#16a34a' : pct > 20 ? '#f59e0b' : '#ef4444'
}

function getImg(type: string, nom = '') {
  if (type === 'tremie')        return '/images/installation/tremie-inox.png'
  if (type === 'depoussiéreur') return '/images/installation/depoussiereur-22kw.png'
  if (type === 'sableuse')      return '/images/installation/sableuse-clemco.png'
  const n = nom.toLowerCase()
  if (n.includes('compair'))    return '/images/installation/compresseur-compair.png'
  if (n.includes('10/105'))     return '/images/installation/compresseur-10-105.png'
  return '/images/installation/compresseur-12-235.png'
}

interface GaugeProps {
  label: string; unit: string; value: string; max: number
  step?: number; onChange: (v: string) => void; icon: React.ReactNode
}
function Gauge({ label, unit, value, max, step = 10, onChange, icon }: GaugeProps) {
  const val = parseFloat(value) || 0
  const pct = max > 0 ? Math.min(100, Math.round((val / max) * 100)) : 0
  const col = gColor(pct)
  return (
    <div>
      <p style={{ margin: '0 0 14px', fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>{label}</p>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 10 }}>
        <div style={{ color: col }}>{icon}</div>
        <div style={{ textAlign: 'right', lineHeight: 1 }}>
          <span style={{ fontSize: '2.8rem', fontWeight: 900, color: col, lineHeight: 1 }}>{Math.round(val)}</span>
          <span style={{ fontSize: '0.9rem', color: '#94a3b8', marginLeft: 6 }}>{unit}</span>
          <span style={{ fontSize: '0.8rem', color: col, marginLeft: 10, fontWeight: 700 }}>({pct}%)</span>
        </div>
      </div>
      <div style={{ height: 14, background: '#e2e8f0', borderRadius: 7, overflow: 'hidden', marginBottom: 14 }}>
        <div style={{ height: '100%', width: `${pct}%`, background: `linear-gradient(90deg,${col}88,${col})`, borderRadius: 7, transition: 'width 0.12s' }} />
      </div>
      <input type="range" min={0} max={max} step={step} value={val}
        onChange={e => onChange(e.target.value)}
        className="ydem-gauge" style={{ width: '100%', accentColor: col }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#b0bec9', marginTop: 4 }}>
        <span>0</span><span>{max} {unit}</span>
      </div>
    </div>
  )
}

export default function DemarrageJourneePage() {
  const { user }  = useAuth()
  const navigate  = useNavigate()

  const [loading,           setLoading]           = useState(true)
  const [saving,            setSaving]            = useState(false)
  const [inst,              setInst]              = useState<any>(null)
  const [siteName,          setSiteName]          = useState('')
  const [cmpIEs,            setCmpIEs]            = useState<InstallationEquipement[]>([])
  const [tremieIEs,         setTremieIEs]         = useState<InstallationEquipement[]>([])
  const [gnrLevels,         setGnrLevels]         = useState<Record<string, string>>({})
  const [absLevels,         setAbsLevels]         = useState<Record<string, string>>({})
  const [hierPrefill,       setHierPrefill]       = useState(false)

  useEffect(() => {
    if (!user?.id) return
    async function load() {
      const { data: profile } = await supabase
        .from('users').select('current_worksite_id').eq('id', user!.id).maybeSingle()
      if (!profile?.current_worksite_id) { navigate('/chef/installation'); return }

      const wsId = profile.current_worksite_id
      const { data: ws } = await supabase.from('worksites').select('name').eq('id', wsId).maybeSingle()
      setSiteName(ws?.name ?? '')

      const { data: installation } = await supabase
        .from('installations').select('*').eq('chantier_id', wsId).eq('statut', 'actif').maybeSingle()
      if (!installation) { navigate('/chef/installation'); return }
      setInst(installation)

      /* Journée déjà démarrée aujourd'hui → aller directement au terrain */
      const today = new Date().toISOString().slice(0, 10)
      const { data: journee } = await supabase
        .from('journees_installation').select('id')
        .eq('installation_id', installation.id).eq('date', today).maybeSingle()
      if (journee) { navigate('/chef/installation/terrain', { replace: true }); return }

      /* Charger les équipements */
      const { data: ies } = await supabase
        .from('installation_equipements').select('*, equipements(*)')
        .eq('installation_id', installation.id)

      const cmps  = (ies ?? []).filter((ie: any) => ie.equipements?.type === 'compresseur') as InstallationEquipement[]
      const trems = (ies ?? []).filter((ie: any) => ie.equipements?.type === 'tremie')        as InstallationEquipement[]
      setCmpIEs(cmps)
      setTremieIEs(trems)

      /* Chercher la journée d'hier pour pré-remplir */
      const hier = new Date()
      hier.setDate(hier.getDate() - 1)
      const hierStr = hier.toISOString().slice(0, 10)
      const { data: hierJ } = await supabase
        .from('journees_installation').select('gnr_l_fin, abrasif_kg_fin')
        .eq('installation_id', installation.id).eq('date', hierStr).maybeSingle()

      const gnr: Record<string, string> = {}
      if (hierJ?.gnr_l_fin != null && cmps.length > 0) {
        const totalCap = cmps.reduce((s, c) => s + (c.equipements?.capacite_gnr ?? 500), 0)
        for (const c of cmps) {
          const cap = c.equipements?.capacite_gnr ?? 500
          const share = totalCap > 0 ? cap / totalCap : 1 / cmps.length
          gnr[c.id] = String(Math.round(hierJ.gnr_l_fin * share))
        }
        setHierPrefill(true)
      } else {
        for (const c of cmps) gnr[c.id] = String(c.niveau_gnr_depart ?? 0)
      }
      setGnrLevels(gnr)

      const abs: Record<string, string> = {}
      if (hierJ?.abrasif_kg_fin != null && trems.length > 0) {
        const totalCap = trems.reduce((s, t) => s + (t.equipements?.capacite_tremie ?? 2500), 0)
        for (const t of trems) {
          const cap = t.equipements?.capacite_tremie ?? 2500
          const share = totalCap > 0 ? cap / totalCap : 1 / trems.length
          abs[t.id] = String(Math.round(hierJ.abrasif_kg_fin * share))
        }
      } else {
        for (const t of trems) abs[t.id] = String(t.quantite_abrasif_depart ?? 0)
      }
      setAbsLevels(abs)

      setLoading(false)
    }
    load()
  }, [user?.id])

  async function demarrer() {
    if (!inst) return
    setSaving(true)
    const today = new Date().toISOString().slice(0, 10)
    const gnrTotal  = Object.values(gnrLevels).reduce((s, v) => s + (parseFloat(v) || 0), 0)
    const absTotal  = Object.values(absLevels).reduce((s, v) => s + (parseFloat(v) || 0), 0)

    await supabase.from('journees_installation').insert({
      installation_id:  inst.id,
      date:             today,
      heure_debut:      new Date().toISOString(),
      gnr_l_debut:      gnrTotal,
      abrasif_kg_debut: absTotal,
    })
    setSaving(false)
    navigate('/chef/installation/terrain', { replace: true })
  }

  const dateStr = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  const SLIDER_CSS = `
    .ydem-gauge{-webkit-appearance:none;appearance:none;height:5px;background:transparent;cursor:pointer;outline:none;}
    .ydem-gauge::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:28px;border-radius:50%;background:#fff;border:3px solid #3FA0D6;box-shadow:0 2px 10px rgba(0,0,0,0.2);cursor:grab;}
    .ydem-gauge::-webkit-slider-thumb:active{transform:scale(1.15);}
    .ydem-gauge::-moz-range-thumb{width:28px;height:28px;border-radius:50%;background:#fff;border:3px solid #3FA0D6;box-shadow:0 2px 10px rgba(0,0,0,0.2);}
    @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
  `

  if (loading) return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', fontFamily: 'system-ui,-apple-system,sans-serif' }}>
      <style>{SLIDER_CSS}</style>

      {/* Header */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
        <button onClick={() => navigate('/chef/installation/vue')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0, padding: 4, flexShrink: 0 }}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ width: 34, height: 34, borderRadius: '50%', background: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Sun size={18} color="#d97706" />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a', textTransform: 'capitalize' }}>{dateStr}</p>
          <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{siteName} · {inst?.nom}</p>
        </div>
      </header>

      <div style={{ padding: '14px 16px 90px', display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* Intro */}
        {hierPrefill ? (
          <div style={{ background: '#f0fdf4', border: '1.5px solid #bbf7d0', borderRadius: 12, padding: '13px 16px' }}>
            <p style={{ margin: 0, fontSize: '0.88rem', color: '#166534', fontWeight: 600, lineHeight: 1.55 }}>
              ✓ Niveaux pré-remplis d'après la clôture d'hier soir. Vérifie et ajuste si besoin.
            </p>
          </div>
        ) : (
          <div style={{ background: '#eff6ff', border: '1.5px solid #bfdbfe', borderRadius: 12, padding: '13px 16px' }}>
            <p style={{ margin: 0, fontSize: '0.88rem', color: '#1e40af', fontWeight: 600, lineHeight: 1.55 }}>
              Enregistre les niveaux du matin avant de démarrer. Les jauges se règlent en faisant glisser le curseur.
            </p>
          </div>
        )}

        {/* Compresseurs → GNR */}
        {cmpIEs.map(cmp => (
          <div key={cmp.id} style={{ background: '#fff', borderRadius: 14, overflow: 'hidden', border: '1.5px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <div style={{ height: 210, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9', position: 'relative' }}>
              <img src={getImg('compresseur', cmp.equipements?.nom ?? '')} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '14px 32px' }} />
              <span style={{ position: 'absolute', top: 10, left: 12, background: '#eff6ff', color: '#3b82f6', border: '1px solid #bfdbfe', borderRadius: 6, padding: '3px 9px', fontSize: '0.68rem', fontWeight: 800 }}>
                Compresseur · GNR
              </span>
            </div>
            <div style={{ padding: '16px 18px' }}>
              <p style={{ margin: '0 0 4px', fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>{cmp.equipements?.nom ?? 'Compresseur'}</p>
              <Gauge
                label="Niveau GNR ce matin"
                unit="L" icon={<Fuel size={20} />}
                value={gnrLevels[cmp.id] ?? '0'}
                max={cmp.equipements?.capacite_gnr ?? 500}
                step={5}
                onChange={v => setGnrLevels(p => ({ ...p, [cmp.id]: v }))}
              />
            </div>
          </div>
        ))}

        {/* Trémies → Abrasif */}
        {tremieIEs.map(tr => (
          <div key={tr.id} style={{ background: '#fff', borderRadius: 14, overflow: 'hidden', border: '1.5px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
            <div style={{ height: 210, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9', position: 'relative' }}>
              <img src="/images/installation/tremie-inox.png" alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '12px 20px' }} />
              <span style={{ position: 'absolute', top: 10, left: 12, background: '#fef3c7', color: '#d97706', border: '1px solid #fde68a', borderRadius: 6, padding: '3px 9px', fontSize: '0.68rem', fontWeight: 800 }}>
                Trémie · Abrasif
              </span>
            </div>
            <div style={{ padding: '16px 18px' }}>
              <p style={{ margin: '0 0 4px', fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>{tr.equipements?.nom ?? 'Trémie'}</p>
              {tr.equipements?.abrasif_type && (
                <p style={{ margin: '0 0 2px', fontSize: '0.72rem', color: '#94a3b8' }}>Abrasif : {tr.equipements.abrasif_type}</p>
              )}
              <Gauge
                label="Niveau abrasif ce matin"
                unit="kg" icon={<Package size={20} />}
                value={absLevels[tr.id] ?? '0'}
                max={tr.equipements?.capacite_tremie ?? 2500}
                step={50}
                onChange={v => setAbsLevels(p => ({ ...p, [tr.id]: v }))}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Bouton "C'est parti !" */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, padding: '14px 16px', background: '#fff', borderTop: '1px solid #e2e8f0', boxShadow: '0 -4px 20px rgba(0,0,0,0.1)' }}>
        <button onClick={demarrer} disabled={saving}
          style={{ width: '100%', padding: '16px', borderRadius: 13, background: '#3FA0D6', color: '#fff', border: 'none', fontWeight: 800, fontSize: '1.1rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 58, boxShadow: '0 4px 16px rgba(63,160,214,0.4)' }}>
          {saving
            ? <><Loader size={22} style={{ animation: 'spin 1s linear infinite' }} /> Démarrage…</>
            : <><Play size={22} fill="#fff" /> C'est parti !</>
          }
        </button>
      </div>
    </div>
  )
}
