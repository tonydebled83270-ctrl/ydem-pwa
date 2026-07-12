import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useInstallation } from '@/hooks/useInstallation'
import {
  Play, Square, AlertTriangle, Droplet, Fuel, LogOut,
  X, Check, Loader, ChevronLeft, RefreshCw, ChevronRight,
  Wind, Pencil, MapPin,
} from 'lucide-react'

/* ── Utilitaires ── */
function gColor(pct: number) {
  return pct > 40 ? '#16a34a' : pct > 20 ? '#f59e0b' : '#ef4444'
}
function fmtH(h: number) {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60)
  if (h < 0.017) return '< 1 min'
  if (hh === 0) return `${mm} min`
  return mm > 0 ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`
}

/* ── Barre de niveau compacte ── */
function NiveauBar({ label, pct, val, unit, color }: {
  label: string; pct: number; val: number; unit: string; color?: string
}) {
  const col = color ?? gColor(pct)
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 3 }}>
        <span style={{ fontSize: '0.66rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
        <span style={{ fontSize: '0.82rem', fontWeight: 800, color: col }}>{Math.round(val)} {unit}</span>
      </div>
      <div style={{ height: 8, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, background: col, borderRadius: 4, transition: 'width 1s ease' }} />
      </div>
      <span style={{ fontSize: '0.62rem', color: col, fontWeight: 700 }}>{pct}%</span>
    </div>
  )
}

/* ── Types modaux ── */
type Modal =
  | { kind: 'abrasif'; tremieId: string; tremieNom: string }
  | { kind: 'gnr';     cmpId: string }
  | { kind: 'anomalie'; ieId?: string }
  | { kind: 'fin' }
  | null

const INP = {
  width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0',
  borderRadius: 8, fontSize: '0.9rem', outline: 'none',
  fontFamily: 'inherit', background: '#f8fafc', boxSizing: 'border-box' as const,
}

/* ════════════════ PAGE ════════════════ */
export default function SuiviTerrainPage() {
  const { user }  = useAuth()
  const navigate  = useNavigate()

  const [worksiteId,  setWorksiteId]  = useState<string | null>(null)
  const [siteName,    setSiteName]    = useState('')
  const [journeeId,   setJourneeId]   = useState<string | null>(null)
  const [checking,    setChecking]    = useState(true)
  const [now,         setNow]         = useState(new Date())
  const [modal,       setModal]       = useState<Modal>(null)
  const [modalVal,    setModalVal]    = useState('')
  const [modalNote,   setModalNote]   = useState('')
  const [anoType,     setAnoType]     = useState('autre')
  const [anoSev,      setAnoSev]      = useState('moyenne')
  const [saving,      setSaving]      = useState(false)
  const [toast,       setToast]       = useState<{ msg: string; ok: boolean } | null>(null)
  const [finGnr,      setFinGnr]      = useState('')
  const [finAbrasif,  setFinAbrasif]  = useState<Record<string, string>>({})

  /* Zone sablée par sableuse — persistée en localStorage */
  const [zones, setZones] = useState<Record<string, string>>({})
  const [editingZone, setEditingZone] = useState<string | null>(null)
  const [zoneInput,   setZoneInput]   = useState('')

  useEffect(() => {
    try {
      const saved = localStorage.getItem('ydem_zones_sablage')
      if (saved) setZones(JSON.parse(saved))
    } catch {}
  }, [])

  function saveZone(sbId: string, val: string) {
    const next = { ...zones, [sbId]: val }
    setZones(next)
    try { localStorage.setItem('ydem_zones_sablage', JSON.stringify(next)) } catch {}
    setEditingZone(null)
  }

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    timerRef.current = setInterval(() => setNow(new Date()), 30_000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [])

  /* Charger profil → worksite */
  useEffect(() => {
    if (!user?.id) return
    async function init() {
      const { data: profile } = await supabase
        .from('users').select('current_worksite_id').eq('id', user!.id).maybeSingle()
      if (!profile?.current_worksite_id) { navigate('/chef/installation'); return }
      const wsId = profile.current_worksite_id
      setWorksiteId(wsId)
      const { data: ws } = await supabase.from('worksites').select('name').eq('id', wsId).maybeSingle()
      setSiteName(ws?.name ?? '')
    }
    init()
  }, [user?.id])

  const inst = useInstallation(worksiteId)

  useEffect(() => {
    if (inst.loading || !inst.installation) return
    async function checkJournee() {
      const d = new Date()
      const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      const { data: j } = await supabase
        .from('journees_installation').select('id')
        .eq('installation_id', inst.installation!.id).eq('date', today).maybeSingle()
      if (!j) { navigate('/chef/installation/demarrage', { replace: true }); return }
      setJourneeId(j.id)
      setChecking(false)
    }
    checkJournee()
  }, [inst.loading, inst.installation?.id])

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok })
    setTimeout(() => setToast(null), 3000)
  }

  function openModal(m: Modal) {
    setModalVal(''); setModalNote(''); setAnoType('autre'); setAnoSev('moyenne')
    if (m?.kind === 'fin') {
      const cmpFirst = inst.compresseurs[0]
      if (cmpFirst) setFinGnr(String(Math.round(inst.gnrLitresRestant(cmpFirst.id))))
      const abs: Record<string, string> = {}
      for (const t of inst.tremies) abs[t.id] = String(Math.round(inst.tremieKgRestant(t.id)))
      setFinAbrasif(abs)
    }
    setModal(m)
  }

  async function submitModal() {
    if (!modal || saving) return
    setSaving(true)
    try {
      if (modal.kind === 'abrasif') {
        const kg = parseFloat(modalVal)
        if (!isNaN(kg) && kg > 0) {
          await inst.addRechargeAbrasif(modal.tremieId, kg, user?.id, modalNote || undefined)
          showToast(`Recharge +${kg} kg enregistrée`)
        }
      } else if (modal.kind === 'gnr') {
        const L = parseFloat(modalVal)
        if (!isNaN(L) && L > 0) {
          await inst.addPleinGNR(modal.cmpId, L, user?.id, modalNote || undefined)
          showToast(`Plein +${L} L enregistré`)
        }
      } else if (modal.kind === 'anomalie') {
        await inst.addAnomalie(modal.ieId ?? null, anoType, modalVal, anoSev, user?.id)
        showToast('Anomalie déclarée')
      } else if (modal.kind === 'fin') {
        const gnrFin     = parseFloat(finGnr) || 0
        const abrasifFin = Object.values(finAbrasif).reduce((s, v) => s + (parseFloat(v) || 0), 0)
        if (journeeId) {
          await supabase.from('journees_installation').update({
            heure_fin: new Date().toISOString(),
            gnr_l_fin: gnrFin,
            abrasif_kg_fin: abrasifFin,
          }).eq('id', journeeId)
        }
        await inst.stopAll()
        showToast('Journée clôturée')
        setModal(null)
        setTimeout(() => navigate('/chef/installation/vue'), 1200)
        return
      }
      setModal(null)
    } finally {
      setSaving(false)
    }
  }

  /* ── Calculs ── */
  const nbActives = inst.sableuses.filter(sb => inst.isActive(sb.id)).length
  const timeStr   = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  const alerts: { msg: string }[] = []
  for (const cmp of inst.compresseurs) {
    const gnrL   = inst.gnrLitresRestant(cmp.id)
    const gnrMax = cmp.niveau_gnr_depart ?? cmp.equipements?.capacite_gnr ?? 1
    const pct    = Math.round((gnrL / gnrMax) * 100)
    if (pct < 25) alerts.push({ msg: `GNR bas — ${cmp.equipements?.nom ?? 'Compresseur'} : ${pct}%` })
  }
  for (const t of inst.tremies) {
    const init  = t.quantite_abrasif_depart ?? 0
    const rch   = inst.rechargesAbrasif.filter(r => r.installation_equipement_id === t.id).reduce((s, r) => s + r.kg_ajoutes, 0)
    const dispo = init + rch
    const rest  = inst.tremieKgRestant(t.id)
    const pct   = dispo > 0 ? Math.round((rest / dispo) * 100) : 0
    if (pct < 25) alerts.push({ msg: `Abrasif bas — ${t.equipements?.nom ?? 'Trémie'} : ${pct}%` })
  }

  /* ── Loading / erreur ── */
  if (inst.loading || checking) return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  if (!inst.installation) return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
      <p style={{ margin: 0, fontWeight: 700, color: '#64748b', textAlign: 'center' }}>Pas d'installation active.</p>
      <button onClick={() => navigate('/chef/installation/creer')}
        style={{ background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: 10, padding: '12px 24px', fontWeight: 700, cursor: 'pointer', fontSize: '0.95rem' }}>
        Créer une installation
      </button>
    </div>
  )

  /* ── RENDU PRINCIPAL ── */
  return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', fontFamily: 'system-ui,-apple-system,sans-serif', paddingBottom: 80 }}>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}} @keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}`}</style>

      {/* ── Header ── */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, position: 'sticky', top: 0, zIndex: 20, boxShadow: '0 1px 6px rgba(0,0,0,0.07)' }}>
        <button onClick={() => navigate('/chef/installation/vue')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0, padding: 4 }}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {inst.installation.nom}
          </p>
          <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8' }}>{siteName}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {nbActives > 0 && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 999, padding: '3px 9px', fontSize: '0.68rem', fontWeight: 800, color: '#16a34a' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a', animation: 'pulse 2s infinite' }} />
              {nbActives} en marche
            </span>
          )}
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', background: '#f1f5f9', borderRadius: 6, padding: '4px 9px' }}>{timeStr}</span>
          <button onClick={() => inst.refresh()} style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0, padding: 4, color: '#94a3b8' }}>
            <RefreshCw size={16} />
          </button>
        </div>
      </header>

      {/* ── Alertes ── */}
      {alerts.length > 0 && (
        <div style={{ background: '#fef2f2', borderBottom: '1px solid #fca5a5', padding: '8px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {alerts.map((a, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <AlertTriangle size={13} color="#ef4444" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.77rem', fontWeight: 700, color: '#dc2626' }}>{a.msg}</span>
            </div>
          ))}
        </div>
      )}

      <div style={{ padding: '12px 12px 0' }}>

        {/* ════════════════════════════════════════════════
            LIGNE DE PRODUCTION — une carte par sableuse
            ════════════════════════════════════════════════ */}
        <p style={{ margin: '0 2px 10px', fontSize: '0.65rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Ligne de production — {inst.sableuses.length} sableuse{inst.sableuses.length > 1 ? 's' : ''}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {inst.sableuses.map(sb => {
            const active  = inst.isActive(sb.id)
            const todayH  = inst.sableuseDureeTodayH(sb.id)

            /* Compresseur et trémie liés à cette sableuse */
            const cmpIE   = inst.compresseurs.find(c => c.id === sb.compresseur_ie_id) ?? inst.compresseurs[0] ?? null
            const trIE    = inst.tremies.find(t => t.id === sb.tremie_ie_id) ?? inst.tremies[0] ?? null

            /* Niveaux compresseur */
            const gnrL    = cmpIE ? inst.gnrLitresRestant(cmpIE.id) : 0
            const gnrMax  = cmpIE ? ((cmpIE.niveau_gnr_depart ?? cmpIE.equipements?.capacite_gnr ?? 1)) : 1
            const gnrPct  = Math.round(Math.min(100, Math.max(0, (gnrL / gnrMax) * 100)))
            const autoH   = cmpIE ? inst.gnrAutonomieH(cmpIE.id) : null

            /* Niveaux trémie */
            const trInit  = trIE ? ((trIE.quantite_abrasif_depart ?? 0) + inst.rechargesAbrasif.filter(r => r.installation_equipement_id === trIE.id).reduce((s, r) => s + r.kg_ajoutes, 0)) : 0
            const trRest  = trIE ? inst.tremieKgRestant(trIE.id) : 0
            const trPct   = trInit > 0 ? Math.round(Math.min(100, Math.max(0, (trRest / trInit) * 100))) : 0

            const zone    = zones[sb.id] ?? ''

            return (
              <div key={sb.id} style={{
                background: '#fff',
                borderRadius: 16,
                border: `2px solid ${active ? '#86efac' : '#e2e8f0'}`,
                boxShadow: active ? '0 4px 20px rgba(22,163,74,0.12)' : '0 2px 8px rgba(0,0,0,0.05)',
                overflow: 'hidden',
              }}>

                {/* ── En-tête sableuse ── */}
                <div style={{
                  background: active ? '#f0fdf4' : '#f8fafc',
                  padding: '10px 14px',
                  display: 'flex', alignItems: 'center', gap: 10,
                  borderBottom: `1px solid ${active ? '#dcfce7' : '#f1f5f9'}`,
                }}>
                  <span style={{
                    width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
                    background: active ? '#16a34a' : '#cbd5e1',
                    boxShadow: active ? '0 0 0 3px rgba(22,163,74,0.25)' : 'none',
                    animation: active ? 'pulse 2s infinite' : 'none',
                  }} />
                  <span style={{ flex: 1, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
                    {sb.equipements?.nom ?? 'Sableuse'}
                  </span>
                  <span style={{
                    fontSize: '0.72rem', fontWeight: 700,
                    color: active ? '#16a34a' : '#94a3b8',
                    background: active ? '#dcfce7' : '#f1f5f9',
                    padding: '3px 9px', borderRadius: 999,
                  }}>
                    {active ? '● EN MARCHE' : '○ ARRÊTÉE'}
                  </span>
                  {todayH > 0 && (
                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600, background: '#f1f5f9', padding: '3px 8px', borderRadius: 6 }}>
                      {fmtH(todayH)} auj.
                    </span>
                  )}
                </div>

                <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>

                  {/* ── Chaîne : Compresseur → Trémie ── */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 8, alignItems: 'center' }}>

                    {/* Compresseur */}
                    {cmpIE ? (
                      <div style={{
                        background: '#eff6ff', borderRadius: 12, padding: '10px 12px',
                        border: `1.5px solid ${gnrPct < 25 ? '#fca5a5' : '#bfdbfe'}`,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                          <Fuel size={13} color="#3b82f6" />
                          <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Compresseur</span>
                        </div>
                        <p style={{ margin: '0 0 6px', fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                          {cmpIE.equipements?.nom ?? '—'}
                        </p>
                        <NiveauBar label="GNR" pct={gnrPct} val={gnrL} unit="L" color="#3b82f6" />
                        {autoH != null && (
                          <p style={{ margin: '4px 0 0', fontSize: '0.65rem', color: autoH < 2 ? '#dc2626' : '#64748b', fontWeight: 600 }}>
                            Autonomie : {fmtH(autoH)}
                          </p>
                        )}
                        <button
                          onClick={() => navigate(`/chef/installation/compresseur/${cmpIE.id}`)}
                          style={{ marginTop: 8, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, background: '#dbeafe', border: 'none', borderRadius: 7, padding: '5px', fontSize: '0.68rem', fontWeight: 700, color: '#1d4ed8', cursor: 'pointer' }}>
                          Détail <ChevronRight size={11} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ background: '#f8fafc', borderRadius: 12, padding: '10px 12px', border: '1.5px dashed #e2e8f0', textAlign: 'center' }}>
                        <p style={{ margin: 0, fontSize: '0.72rem', color: '#94a3b8' }}>Pas de compresseur lié</p>
                      </div>
                    )}

                    {/* Flèche centrale */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                      <div style={{ width: 1, height: 12, background: '#e2e8f0' }} />
                      <div style={{ width: 28, height: 28, borderRadius: '50%', background: active ? '#dcfce7' : '#f1f5f9', border: `2px solid ${active ? '#86efac' : '#e2e8f0'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: '0.8rem' }}>⚙</span>
                      </div>
                      <div style={{ width: 1, height: 12, background: '#e2e8f0' }} />
                    </div>

                    {/* Trémie */}
                    {trIE ? (
                      <div style={{
                        background: '#fffbeb', borderRadius: 12, padding: '10px 12px',
                        border: `1.5px solid ${trPct < 25 ? '#fca5a5' : '#fde68a'}`,
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                          <Droplet size={13} color="#d97706" />
                          <span style={{ fontSize: '0.65rem', fontWeight: 800, color: '#d97706', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Trémie</span>
                        </div>
                        <p style={{ margin: '0 0 6px', fontSize: '0.78rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.3 }}>
                          {trIE.equipements?.nom ?? '—'}
                        </p>
                        {trIE.equipements?.abrasif_type && (
                          <p style={{ margin: '0 0 4px', fontSize: '0.62rem', color: '#92400e' }}>
                            {trIE.equipements.abrasif_type}
                          </p>
                        )}
                        <NiveauBar label="Abrasif" pct={trPct} val={trRest} unit="kg" color="#d97706" />
                        <button
                          onClick={() => openModal({ kind: 'abrasif', tremieId: trIE.id, tremieNom: trIE.equipements?.nom ?? 'Trémie' })}
                          style={{ marginTop: 8, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4, background: '#fef3c7', border: 'none', borderRadius: 7, padding: '5px', fontSize: '0.68rem', fontWeight: 700, color: '#92400e', cursor: 'pointer' }}>
                          + Recharge
                        </button>
                      </div>
                    ) : (
                      <div style={{ background: '#f8fafc', borderRadius: 12, padding: '10px 12px', border: '1.5px dashed #e2e8f0', textAlign: 'center' }}>
                        <p style={{ margin: 0, fontSize: '0.72rem', color: '#94a3b8' }}>Pas de trémie liée</p>
                      </div>
                    )}
                  </div>

                  {/* ── Zone sablée ── */}
                  <div style={{ background: '#f8fafc', borderRadius: 10, padding: '10px 12px', border: '1.5px solid #e2e8f0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: editingZone === sb.id ? 8 : 0 }}>
                      <MapPin size={13} color="#64748b" style={{ flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Zone sablée</span>
                      {editingZone !== sb.id && (
                        <button onClick={() => { setEditingZone(sb.id); setZoneInput(zone) }}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0, padding: 2, color: '#94a3b8' }}>
                          <Pencil size={13} />
                        </button>
                      )}
                    </div>
                    {editingZone === sb.id ? (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <input
                          autoFocus
                          value={zoneInput}
                          onChange={e => setZoneInput(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') saveZone(sb.id, zoneInput) }}
                          placeholder="ex : Fond de cale bâbord, Coque tribord…"
                          style={{ ...INP, flex: 1, fontSize: '0.82rem', padding: '7px 10px' }}
                        />
                        <button onClick={() => saveZone(sb.id, zoneInput)}
                          style={{ background: '#16a34a', color: '#fff', border: 'none', borderRadius: 7, padding: '7px 12px', cursor: 'pointer', flexShrink: 0 }}>
                          <Check size={14} />
                        </button>
                        <button onClick={() => setEditingZone(null)}
                          style={{ background: '#f1f5f9', border: 'none', borderRadius: 7, padding: '7px 10px', cursor: 'pointer', color: '#64748b', flexShrink: 0 }}>
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: zone ? 600 : 400, color: zone ? '#0f172a' : '#94a3b8', fontStyle: zone ? 'normal' : 'italic', paddingTop: 2 }}>
                        {zone || 'Non renseignée — appuie sur ✎ pour saisir'}
                      </p>
                    )}
                  </div>

                  {/* ── Bouton START / STOP ── */}
                  <button
                    onClick={() => active ? inst.stopSableuse(sb.id) : inst.startSableuse(sb.id)}
                    style={{
                      width: '100%', padding: '13px', borderRadius: 12, border: 'none',
                      background: active ? '#fef2f2' : '#f0fdf4',
                      color: active ? '#ef4444' : '#16a34a',
                      border: `2px solid ${active ? '#fca5a5' : '#86efac'}`,
                      fontWeight: 800, fontSize: '0.95rem', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}>
                    {active
                      ? <><Square size={16} fill="currentColor" /> Arrêter {sb.equipements?.nom ?? 'la sableuse'}</>
                      : <><Play  size={16} fill="currentColor" /> Démarrer {sb.equipements?.nom ?? 'la sableuse'}</>
                    }
                  </button>

                </div>
              </div>
            )
          })}
        </div>

        {/* ════════════════════════════════════════════════
            DÉPOUSSIÉREUR
            ════════════════════════════════════════════════ */}
        {inst.depoussiéreurs.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <p style={{ margin: '0 2px 10px', fontSize: '0.65rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Dépoussiéreur
            </p>
            {inst.depoussiéreurs.map(dep => {
              const totalH = inst.sableuses.reduce((s, sb) => s + inst.sableuseDureeTodayH(sb.id), 0)
              return (
                <div key={dep.id} style={{ background: '#fff', borderRadius: 16, border: `2px solid ${nbActives > 0 ? '#a7f3d0' : '#e2e8f0'}`, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 38, height: 38, borderRadius: '50%', background: nbActives > 0 ? '#d1fae5' : '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Wind size={20} color={nbActives > 0 ? '#059669' : '#94a3b8'} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>{dep.equipements?.nom ?? 'Dépoussiéreur'}</p>
                      <p style={{ margin: 0, fontSize: '0.72rem', color: nbActives > 0 ? '#059669' : '#94a3b8', fontWeight: 600 }}>
                        {nbActives > 0 ? `● Aspiration active — ${nbActives} sableuse${nbActives > 1 ? 's' : ''} en marche` : '○ En veille — aucune sableuse active'}
                      </p>
                    </div>
                    {totalH > 0 && (
                      <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', background: '#f1f5f9', padding: '3px 8px', borderRadius: 6 }}>
                        {fmtH(totalH)} auj.
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => openModal({ kind: 'anomalie', ieId: dep.id })}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '10px', background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: 10, color: '#c2410c', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                    <AlertTriangle size={15} /> Signaler seau plein ou anomalie
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Résumé session du jour */}
        {inst.sableuses.some(sb => inst.sableuseDureeTodayH(sb.id) > 0) && (
          <div style={{ marginTop: 12, background: '#fff', borderRadius: 14, border: '1.5px solid #e2e8f0', padding: '12px 14px', display: 'flex', gap: 16, justifyContent: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                {fmtH(inst.sableuses.reduce((max, sb) => Math.max(max, inst.sableuseDureeTodayH(sb.id)), 0))}
              </p>
              <p style={{ margin: '2px 0 0', fontSize: '0.63rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Sablage auj.</p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 900, color: '#d97706', lineHeight: 1 }}>
                {Math.round(inst.abrasifDispo - inst.abrasifKgRestant)} kg
              </p>
              <p style={{ margin: '2px 0 0', fontSize: '0.63rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Abrasif consommé</p>
            </div>
          </div>
        )}
      </div>

      {/* ── Barre d'actions du bas ── */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: '#fff', borderTop: '1px solid #e2e8f0', boxShadow: '0 -4px 20px rgba(0,0,0,0.08)', display: 'flex', gap: 0 }}>
        {[
          {
            icon: <Droplet size={20} />, label: 'Abrasif', color: '#d97706',
            onClick: () => {
              const t = inst.tremies[0]
              if (t) openModal({ kind: 'abrasif', tremieId: t.id, tremieNom: t.equipements?.nom ?? 'Trémie' })
            },
          },
          {
            icon: <Fuel size={20} />, label: 'GNR', color: '#3b82f6',
            onClick: () => { const c = inst.compresseurs[0]; if (c) openModal({ kind: 'gnr', cmpId: c.id }) },
          },
          {
            icon: <AlertTriangle size={20} />, label: 'Anomalie', color: '#f59e0b',
            onClick: () => openModal({ kind: 'anomalie' }),
          },
          {
            icon: <LogOut size={20} />, label: 'Fin journée', color: '#ef4444',
            onClick: () => openModal({ kind: 'fin' }),
          },
        ].map(({ icon, label, color, onClick }) => (
          <button key={label} onClick={onClick}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, padding: '10px 4px 14px', background: 'none', border: 'none', cursor: 'pointer', color }}>
            {icon}
            <span style={{ fontSize: '0.6rem', fontWeight: 700, color }}>{label}</span>
          </button>
        ))}
      </div>

      {/* ════════════════ MODALS ════════════════ */}
      {modal && (
        <>
          <div onClick={() => setModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 300 }} />
          <div onClick={e => e.stopPropagation()} style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 310, background: '#fff', borderRadius: '20px 20px 0 0', padding: '20px 18px 32px', boxShadow: '0 -8px 40px rgba(0,0,0,0.18)', maxHeight: '88svh', overflowY: 'auto' }}>
            <div style={{ width: 36, height: 4, background: '#e2e8f0', borderRadius: 2, margin: '0 auto 18px' }} />

            {/* ── Recharge abrasif ── */}
            {modal.kind === 'abrasif' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                  <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Recharge abrasif — {modal.tremieNom}</p>
                  <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><X size={14} color="#64748b" /></button>
                </div>
                {inst.tremies.length > 1 && (
                  <div style={{ marginBottom: 14 }}>
                    <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Trémie</p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {inst.tremies.map(t => (
                        <button key={t.id}
                          onClick={() => setModal({ kind: 'abrasif', tremieId: t.id, tremieNom: t.equipements?.nom ?? 'Trémie' })}
                          style={{ flex: 1, padding: '8px', borderRadius: 8, border: `2px solid ${modal.tremieId === t.id ? '#d97706' : '#e2e8f0'}`, background: modal.tremieId === t.id ? '#fef3c7' : '#fff', color: modal.tremieId === t.id ? '#d97706' : '#64748b', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                          {t.equipements?.nom ?? 'Trémie'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ marginBottom: 14 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Quantité ajoutée (kg)</p>
                  <div style={{ position: 'relative' }}>
                    <input type="number" min="1" step="50" value={modalVal} onChange={e => setModalVal(e.target.value)} autoFocus placeholder="0" style={{ ...INP, fontSize: '1.5rem', fontWeight: 900, textAlign: 'right', paddingRight: 50 }} />
                    <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#94a3b8' }}>kg</span>
                  </div>
                </div>
                <div style={{ marginBottom: 18 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Note (optionnel)</p>
                  <input type="text" value={modalNote} onChange={e => setModalNote(e.target.value)} placeholder="ex : recharge matin" style={INP} />
                </div>
              </>
            )}

            {/* ── Plein GNR ── */}
            {modal.kind === 'gnr' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                  <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Plein GNR — {inst.compresseurs.find(c => c.id === modal.cmpId)?.equipements?.nom ?? 'Compresseur'}</p>
                  <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><X size={14} color="#64748b" /></button>
                </div>
                <div style={{ marginBottom: 14 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Litres ajoutés (L)</p>
                  <div style={{ position: 'relative' }}>
                    <input type="number" min="1" step="5" value={modalVal} onChange={e => setModalVal(e.target.value)} autoFocus placeholder="0" style={{ ...INP, fontSize: '1.5rem', fontWeight: 900, textAlign: 'right', paddingRight: 44 }} />
                    <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#94a3b8' }}>L</span>
                  </div>
                </div>
                <div style={{ marginBottom: 18 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Note (optionnel)</p>
                  <input type="text" value={modalNote} onChange={e => setModalNote(e.target.value)} placeholder="ex : plein à 14h" style={INP} />
                </div>
              </>
            )}

            {/* ── Anomalie ── */}
            {modal.kind === 'anomalie' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                  <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Déclarer une anomalie</p>
                  <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><X size={14} color="#64748b" /></button>
                </div>
                <div style={{ marginBottom: 14 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Type</p>
                  <select value={anoType} onChange={e => setAnoType(e.target.value)} style={INP}>
                    {[['bouchage','Bouchage'],['fuite','Fuite'],['pression_faible','Pression trop faible'],['arret_inopiné','Arrêt inopiné'],['seau_plein','Seau dépoussiéreur plein'],['autre','Autre']].map(([v,l]) => (
                      <option key={v} value={v}>{l}</option>
                    ))}
                  </select>
                </div>
                <div style={{ marginBottom: 14 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Gravité</p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {([['faible','#16a34a'],['moyenne','#f59e0b'],['critique','#ef4444']] as const).map(([s,c]) => (
                      <button key={s} onClick={() => setAnoSev(s)}
                        style={{ flex: 1, padding: '8px', borderRadius: 8, border: `2px solid ${anoSev === s ? c : '#e2e8f0'}`, background: anoSev === s ? `${c}18` : '#fff', color: anoSev === s ? c : '#64748b', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', textTransform: 'capitalize' }}>
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ marginBottom: 18 }}>
                  <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>Description *</p>
                  <textarea value={modalVal} onChange={e => setModalVal(e.target.value)} placeholder="Décrivez l'anomalie…" autoFocus style={{ ...INP, height: 90, resize: 'vertical' } as any} />
                </div>
              </>
            )}

            {/* ── Fin de journée ── */}
            {modal.kind === 'fin' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Clôturer la journée</p>
                  <button onClick={() => setModal(null)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><X size={14} color="#64748b" /></button>
                </div>
                <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 20, justifyContent: 'center' }}>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>
                      {fmtH(inst.sableuses.reduce((max, sb) => Math.max(max, inst.sableuseDureeTodayH(sb.id)), 0))}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.65rem', color: '#94a3b8' }}>Sablage aujourd'hui</p>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 900, color: '#d97706', lineHeight: 1 }}>{Math.round(inst.abrasifDispo - inst.abrasifKgRestant)} kg</p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.65rem', color: '#94a3b8' }}>Abrasif consommé</p>
                  </div>
                </div>
                {inst.compresseurs.map(cmp => (
                  <div key={cmp.id} style={{ marginBottom: 14 }}>
                    <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>GNR restant — {cmp.equipements?.nom ?? 'Compresseur'} (L)</p>
                    <div style={{ position: 'relative' }}>
                      <input type="number" min="0" value={finGnr} onChange={e => setFinGnr(e.target.value)} style={{ ...INP, fontSize: '1.3rem', fontWeight: 900, textAlign: 'right', paddingRight: 40 }} />
                      <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#94a3b8' }}>L</span>
                    </div>
                  </div>
                ))}
                {inst.tremies.map(t => (
                  <div key={t.id} style={{ marginBottom: 14 }}>
                    <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>{t.equipements?.nom ?? 'Trémie'} — abrasif restant (kg)</p>
                    <div style={{ position: 'relative' }}>
                      <input type="number" min="0" value={finAbrasif[t.id] ?? ''} onChange={e => setFinAbrasif(p => ({ ...p, [t.id]: e.target.value }))} style={{ ...INP, fontSize: '1.3rem', fontWeight: 900, textAlign: 'right', paddingRight: 44 }} />
                      <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#94a3b8' }}>kg</span>
                    </div>
                  </div>
                ))}
                <p style={{ margin: '0 0 18px', fontSize: '0.78rem', color: '#94a3b8' }}>
                  Toutes les sableuses en marche seront arrêtées automatiquement.
                </p>
              </>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setModal(null)} style={{ flex: 1, padding: '12px', background: '#f1f5f9', border: 'none', borderRadius: 10, fontSize: '0.88rem', fontWeight: 700, color: '#64748b', cursor: 'pointer' }}>
                Annuler
              </button>
              <button onClick={submitModal}
                disabled={saving || (modal.kind === 'anomalie' && !modalVal.trim()) || (['abrasif','gnr'].includes(modal.kind) && !parseFloat(modalVal))}
                style={{
                  flex: 2, padding: '12px', borderRadius: 10, fontSize: '0.88rem', fontWeight: 800,
                  background: modal.kind === 'fin' ? '#ef4444' : '#3FA0D6', color: '#fff', border: 'none',
                  cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  opacity: saving ? 0.7 : 1,
                }}>
                {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={16} />}
                {modal.kind === 'fin' ? 'Clôturer la journée' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Toast ── */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 80, left: '50%', transform: 'translateX(-50%)', background: toast.ok ? '#0f172a' : '#dc2626', color: '#fff', borderRadius: 10, padding: '10px 20px', fontSize: '0.85rem', fontWeight: 700, zIndex: 400, boxShadow: '0 8px 30px rgba(0,0,0,0.25)', display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
          {toast.ok ? <Check size={14} /> : <AlertTriangle size={14} />}
          {toast.msg}
        </div>
      )}
    </div>
  )
}
