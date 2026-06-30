import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useInstallation } from '@/hooks/useInstallation'
import {
  Play, Square, AlertTriangle, Droplet, Fuel, LogOut,
  X, Check, Loader, ChevronLeft, RefreshCw, Settings,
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

/* ── Types modaux ── */
type Modal =
  | { kind: 'abrasif'; tremieId: string; tremieNom: string }
  | { kind: 'gnr';     cmpId: string }
  | { kind: 'anomalie' }
  | { kind: 'fin' }
  | null

/* ── Barre de niveau compacte ── */
function LevelBar({ label, pct, val, unit }: { label: string; pct: number; val: number; unit: string }) {
  const col = gColor(pct)
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</span>
        <span style={{ fontSize: '0.8rem', fontWeight: 800, color: col }}>{Math.round(val)} {unit}</span>
      </div>
      <div style={{ height: 7, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, background: col, borderRadius: 4, transition: 'width 1s ease' }} />
      </div>
      <span style={{ fontSize: '0.65rem', color: col, fontWeight: 700 }}>{pct}%</span>
    </div>
  )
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

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  /* Tick toutes les 30s */
  useEffect(() => {
    timerRef.current = setInterval(() => setNow(new Date()), 30_000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [])

  /* Charger profil → worksite + vérifier journée */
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

  /* Vérifier journée dès que l'installation est chargée */
  useEffect(() => {
    if (inst.loading || !inst.installation) return
    async function checkJournee() {
      const d = new Date(); const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      const { data: j } = await supabase
        .from('journees_installation').select('id')
        .eq('installation_id', inst.installation!.id).eq('date', today).maybeSingle()
      if (!j) {
        navigate('/chef/installation/demarrage', { replace: true }); return
      }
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
    setModalVal('')
    setModalNote('')
    setAnoType('autre')
    setAnoSev('moyenne')
    if (m?.kind === 'fin') {
      /* Pré-remplir avec niveaux calculés */
      const cmp = inst.compresseurs[0]
      if (cmp) setFinGnr(String(Math.round(inst.gnrLitresRestant(cmp.id))))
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
        await inst.addAnomalie(null, anoType, modalVal, anoSev, user?.id)
        showToast('Anomalie déclarée')
      } else if (modal.kind === 'fin') {
        const gnrFin     = parseFloat(finGnr) || 0
        const abrasifFin = Object.values(finAbrasif).reduce((s, v) => s + (parseFloat(v) || 0), 0)
        if (journeeId) {
          await supabase.from('journees_installation').update({
            heure_fin:    new Date().toISOString(),
            gnr_l_fin:    gnrFin,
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

  /* ── Stats journée ── */
  const totalSablageH = inst.sableuses.reduce((max, sb) => Math.max(max, inst.sableuseDureeTodayH(sb.id)), 0)
  const cmp           = inst.compresseurs[0]
  const gnrRestL      = cmp ? inst.gnrLitresRestant(cmp.id) : 0
  const gnrMaxL       = cmp?.niveau_gnr_depart ?? 1
  const gnrPct        = Math.round((gnrRestL / gnrMaxL) * 100)
  const nbActives     = inst.sableuses.filter(sb => inst.isActive(sb.id)).length

  /* Alertes */
  const alerts: string[] = []
  if (gnrPct < 25) alerts.push(`GNR bas — ${gnrPct}% restant`)
  for (const t of inst.tremies) {
    const pct = inst.abrasifDispo > 0 ? Math.round((inst.tremieKgRestant(t.id) / (t.quantite_abrasif_depart ?? 1)) * 100) : 0
    if (pct < 25) alerts.push(`${t.equipements?.nom ?? 'Trémie'} — ${pct}% restant`)
  }

  const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  const INP = { width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: '0.9rem', outline: 'none', fontFamily: 'inherit', background: '#f8fafc' } as const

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

  return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', fontFamily: 'system-ui,-apple-system,sans-serif' }}>

      {/* ── Header ── */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10, position: 'sticky', top: 0, zIndex: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <button onClick={() => navigate('/chef/installation/vue')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0, padding: 4 }}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.92rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {inst.installation.nom}
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8' }}>{siteName}</p>
            {nbActives > 0 && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: '0.65rem', color: '#16a34a', fontWeight: 700 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#16a34a', boxShadow: '0 0 0 2px rgba(22,163,74,0.25)' }} />
                {nbActives} en marche
              </span>
            )}
          </div>
        </div>
        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#64748b', background: '#f1f5f9', borderRadius: 6, padding: '4px 10px' }}>{timeStr}</span>
        <button onClick={() => inst.refresh()} style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0, padding: 4, color: '#94a3b8' }}>
          <RefreshCw size={16} />
        </button>
        <button onClick={() => navigate('/chef/installation/vue')} style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0, padding: 4, color: '#94a3b8' }}>
          <Settings size={18} />
        </button>
      </header>

      {/* ── Alertes ── */}
      {alerts.length > 0 && (
        <div style={{ background: '#fef2f2', borderBottom: '1px solid #fca5a5', padding: '8px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {alerts.map((a, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <AlertTriangle size={13} color="#ef4444" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '0.77rem', fontWeight: 700, color: '#dc2626' }}>{a}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Bandes de niveaux ── */}
      <div style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 14px', display: 'flex', gap: 14 }}>
        {cmp && (
          <LevelBar label="GNR" pct={Math.max(0, Math.min(100, gnrPct))} val={gnrRestL} unit="L" />
        )}
        {inst.tremies.map(t => {
          const init  = t.quantite_abrasif_depart ?? 0
          const recharges = inst.rechargesAbrasif.filter(r => r.installation_equipement_id === t.id).reduce((s, r) => s + r.kg_ajoutes, 0)
          const dispo = init + recharges
          const rest  = inst.tremieKgRestant(t.id)
          const pct   = dispo > 0 ? Math.round((rest / dispo) * 100) : 0
          return (
            <LevelBar key={t.id} label={t.equipements?.nom ?? 'Trémie'} pct={Math.max(0, Math.min(100, pct))} val={rest} unit="kg" />
          )
        })}
      </div>

      {/* ── Sableuses ── */}
      <div style={{ padding: '14px 12px 90px' }}>
        <p style={{ margin: '0 4px 10px', fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Sableuses ({inst.sableuses.length})
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {inst.sableuses.map(sb => {
            const active   = inst.isActive(sb.id)
            const todayH   = inst.sableuseDureeTodayH(sb.id)
            const debit    = sb.equipements?.debit_abrasif_kg_h ?? null

            return (
              <div key={sb.id} style={{
                background: '#fff', borderRadius: 14, overflow: 'hidden',
                border: `2px solid ${active ? '#bbf7d0' : '#e2e8f0'}`,
                boxShadow: active ? '0 4px 16px rgba(22,163,74,0.14)' : '0 2px 6px rgba(0,0,0,0.05)',
              }}>
                {/* Photo */}
                <div style={{ height: 130, background: active ? '#f0fdf4' : '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', borderBottom: `1px solid ${active ? '#dcfce7' : '#f1f5f9'}` }}>
                  <img src="/images/installation/sableuse-clemco.png" alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '8px 10px', opacity: active ? 1 : 0.5, transition: 'opacity 0.3s' }} />
                  {/* Indicateur statut */}
                  <span style={{
                    position: 'absolute', top: 8, right: 8,
                    display: 'flex', alignItems: 'center', gap: 4,
                    background: active ? '#f0fdf4' : '#f8fafc',
                    border: `1px solid ${active ? '#bbf7d0' : '#e2e8f0'}`,
                    borderRadius: 999, padding: '3px 8px', fontSize: '0.6rem', fontWeight: 800,
                    color: active ? '#16a34a' : '#94a3b8',
                  }}>
                    <span style={{ width: 5, height: 5, borderRadius: '50%', background: active ? '#16a34a' : '#d1d5db', boxShadow: active ? '0 0 0 2.5px rgba(22,163,74,0.3)' : 'none' }} />
                    {active ? 'EN MARCHE' : 'ARRÊT'}
                  </span>
                </div>

                {/* Infos */}
                <div style={{ padding: '10px 10px 12px' }}>
                  <p style={{ margin: '0 0 2px', fontWeight: 800, fontSize: '0.82rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sb.equipements?.nom ?? 'Sableuse'}
                  </p>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                    {active && todayH > 0 && (
                      <span style={{ fontSize: '0.68rem', color: '#16a34a', fontWeight: 700 }}>{fmtH(todayH)} auj.</span>
                    )}
                    {debit && active && (
                      <span style={{ fontSize: '0.68rem', color: '#64748b' }}>{debit} kg/h</span>
                    )}
                  </div>
                  {/* Bouton START / STOP */}
                  <button
                    onClick={() => active ? inst.stopSableuse(sb.id) : inst.startSableuse(sb.id)}
                    style={{
                      width: '100%', padding: '10px 6px', borderRadius: 9,
                      background: active ? '#fef2f2' : '#f0fdf4',
                      color: active ? '#ef4444' : '#16a34a',
                      border: `2px solid ${active ? '#fca5a5' : '#bbf7d0'}`,
                      fontWeight: 800, fontSize: '0.82rem', cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    }}>
                    {active
                      ? <><Square size={12} fill="currentColor" /> STOP</>
                      : <><Play  size={12} fill="currentColor" /> START</>
                    }
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* Résumé session */}
        {totalSablageH > 0 && (
          <div style={{ background: '#fff', borderRadius: 12, border: '1.5px solid #e2e8f0', padding: '12px 16px', marginTop: 12, display: 'flex', gap: 20, justifyContent: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{fmtH(totalSablageH)}</p>
              <p style={{ margin: '2px 0 0', fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Sablage auj.</p>
            </div>
            {nbActives > 0 && (
              <div style={{ textAlign: 'center' }}>
                <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 900, color: '#16a34a', lineHeight: 1 }}>{nbActives}</p>
                <p style={{ margin: '2px 0 0', fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em' }}>En marche</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Barre d'actions du bas ── */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: '#fff', borderTop: '1px solid #e2e8f0', boxShadow: '0 -4px 20px rgba(0,0,0,0.08)', display: 'flex', gap: 0 }}>
        {[
          {
            icon: <Droplet size={18} />, label: 'Abrasif', color: '#d97706',
            onClick: () => {
              const t = inst.tremies[0]
              if (t) openModal({ kind: 'abrasif', tremieId: t.id, tremieNom: t.equipements?.nom ?? 'Trémie' })
            },
          },
          {
            icon: <Fuel size={18} />, label: 'GNR', color: '#3b82f6',
            onClick: () => { if (cmp) openModal({ kind: 'gnr', cmpId: cmp.id }) },
          },
          {
            icon: <AlertTriangle size={18} />, label: 'Anomalie', color: '#f59e0b',
            onClick: () => openModal({ kind: 'anomalie' }),
          },
          {
            icon: <LogOut size={18} />, label: 'Fin journée', color: '#ef4444',
            onClick: () => openModal({ kind: 'fin' }),
          },
        ].map(({ icon, label, color, onClick }) => (
          <button key={label} onClick={onClick}
            style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: '10px 4px 12px', background: 'none', border: 'none', cursor: 'pointer', color, borderTop: `2px solid transparent` }}>
            {icon}
            <span style={{ fontSize: '0.62rem', fontWeight: 700, color }}>{label}</span>
          </button>
        ))}
      </div>

      {/* ── Modals ── */}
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
                {/* Sélecteur si plusieurs trémies */}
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
                  <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>Plein GNR — {cmp?.equipements?.nom}</p>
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
                        style={{ flex: 1, padding: '8px', borderRadius: 8, border: `2px solid ${anoSev === s ? c : '#e2e8f0'}`, background: anoSev === s ? `${c}15` : '#fff', color: anoSev === s ? c : '#64748b', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', textTransform: 'capitalize' }}>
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

                {/* Résumé */}
                <div style={{ background: '#f8fafc', borderRadius: 10, padding: '12px 14px', marginBottom: 16, display: 'flex', gap: 20, justifyContent: 'center' }}>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 900, color: '#0f172a', lineHeight: 1 }}>{fmtH(totalSablageH)}</p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.65rem', color: '#94a3b8' }}>Sablage aujourd'hui</p>
                  </div>
                  <div style={{ textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: '1.6rem', fontWeight: 900, color: '#d97706', lineHeight: 1 }}>{Math.round(inst.abrasifDispo - inst.abrasifKgRestant)} kg</p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.65rem', color: '#94a3b8' }}>Abrasif consommé</p>
                  </div>
                </div>

                {/* Niveaux finaux */}
                {cmp && (
                  <div style={{ marginBottom: 14 }}>
                    <p style={{ margin: '0 0 6px', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>GNR restant dans le compresseur (L)</p>
                    <div style={{ position: 'relative' }}>
                      <input type="number" min="0" value={finGnr} onChange={e => setFinGnr(e.target.value)} style={{ ...INP, fontSize: '1.3rem', fontWeight: 900, textAlign: 'right', paddingRight: 40 }} />
                      <span style={{ position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#94a3b8' }}>L</span>
                    </div>
                  </div>
                )}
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

            {/* ── Bouton confirmer ── */}
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setModal(null)} style={{ flex: 1, padding: '12px', background: '#f1f5f9', border: 'none', borderRadius: 10, fontSize: '0.88rem', fontWeight: 700, color: '#64748b', cursor: 'pointer' }}>
                Annuler
              </button>
              <button onClick={submitModal} disabled={saving || (modal.kind === 'anomalie' && !modalVal.trim()) || (['abrasif','gnr'].includes(modal.kind) && !parseFloat(modalVal))}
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

      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
