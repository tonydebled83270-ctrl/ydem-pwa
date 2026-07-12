import React, { useState } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { useInstallation } from '@/hooks/useInstallation'
import {
  ChevronLeft, RefreshCw, Droplet, Fuel, AlertTriangle,
  Loader, Check, Package, Wind,
} from 'lucide-react'

function fmtH(h: number): string {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60)
  if (h < 0.017) return '< 1 min'
  if (hh === 0) return `${mm} min`
  return mm > 0 ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`
}

function fmtDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso)
  const diff = Date.now() - d.getTime()
  if (diff < 60_000) return 'À l\'instant'
  if (diff < 3_600_000) return `Il y a ${Math.round(diff / 60_000)} min`
  if (diff < 86_400_000) return `Auj. ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
  if (diff < 2 * 86_400_000) return `Hier ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export default function EquipementDetailPage() {
  const { ieId }          = useParams<{ ieId: string }>()
  const navigate          = useNavigate()
  const [searchParams]    = useSearchParams()
  const { user }          = useAuth()

  const wsid   = searchParams.get('wsid')
  const instId = searchParams.get('inst')

  const inst = useInstallation(wsid, instId)

  const ie = [...inst.compresseurs, ...inst.tremies, ...inst.depoussiéreurs, ...inst.sableuses]
    .find(e => e.id === ieId) ?? null

  const type      = ie?.equipements?.type
  const nom       = ie?.equipements?.nom ?? 'Équipement'
  const etat      = ie ? inst.etatIE(ie) : null
  const niveau    = etat?.valeur ?? 0
  const niveauColor = etat
    ? (etat.niveau === 'danger' ? '#dc2626' : etat.niveau === 'warning' ? '#d97706' : '#16a34a')
    : '#94a3b8'

  const sbPartagees = inst.sharingMap.get(ieId ?? '') ?? []

  /* ── Détail niveau selon type ── */
  let levelLabel = `${niveau}%`
  if (type === 'compresseur' && ie) {
    const litres = inst.gnrLitresRestant(ie.id)
    const autoH  = inst.gnrAutonomieH(ie.id)
    levelLabel   = `${niveau}% · ${Math.round(litres)} L restants`
    if (autoH !== null && autoH > 0) levelLabel += ` · ≈ ${fmtH(autoH)}`
  } else if (type === 'tremie' && ie) {
    const kg   = inst.tremieKgRestant(ie.id)
    levelLabel = `${niveau}% · ${Math.round(kg)} kg restants`
  } else if (type === 'depoussiéreur') {
    levelLabel = `${niveau}% rempli${niveau > 85 ? ' — À VIDER' : ''}`
  }

  /* ── Icône selon type ── */
  const TypeIcon = type === 'tremie' ? Package : type === 'depoussiéreur' ? Wind : Fuel

  /* ── Photo ── */
  const photo = (() => {
    const n = nom.toLowerCase()
    if (type === 'compresseur') {
      if (n.includes('compair'))                        return '/images/installation/compresseur-compair.png'
      if (n.includes('10/105') || n.includes('10-105')) return '/images/installation/compresseur-10-105.png'
      return '/images/installation/compresseur-12-235.png'
    }
    if (type === 'tremie')        return '/images/installation/tremie-inox.png'
    if (type === 'depoussiéreur') return '/images/installation/depoussiereur-22kw.png'
    if (type === 'sableuse')      return '/images/installation/sableuse-clemco.png'
    return '/images/installation/compresseur-12-235.png'
  })()

  /* ── Historique fusionné ── */
  type Ev = { id: string; at: string; label: string; color: string }
  const events: Ev[] = [
    ...inst.rechargesAbrasif
      .filter(r => r.installation_equipement_id === ieId)
      .map(r => ({
        id: r.id, at: r.created_at,
        label: `Recharge +${r.kg_ajoutes} kg${r.note ? ` · ${r.note}` : ''}`,
        color: '#16a34a',
      })),
    ...inst.pleinsGNR
      .filter(p => p.installation_equipement_id === ieId)
      .map(p => ({
        id: p.id, at: p.created_at,
        label: `Plein +${p.litres_ajoutes} L${p.note ? ` · ${p.note}` : ''}`,
        color: '#3FA0D6',
      })),
    ...inst.anomalies
      .filter(a => a.installation_equipement_id === ieId)
      .map(a => ({
        id: a.id, at: a.created_at,
        label: `Anomalie : ${a.type}${a.description ? ` — ${a.description}` : ''}`,
        color: a.severite === 'critique' ? '#dc2626' : a.severite === 'moyenne' ? '#d97706' : '#64748b',
      })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 15)

  /* ── Modal actions ── */
  const [modal,    setModal]    = useState<'recharge' | 'plein' | 'anomalie' | null>(null)
  const [modalVal, setModalVal] = useState('')
  const [modalNote,setModalNote]= useState('')
  const [saving,   setSaving]   = useState(false)
  const [toast,    setToast]    = useState<string | null>(null)

  function showToast(msg: string) { setToast(msg); setTimeout(() => setToast(null), 3000) }

  async function submitAction() {
    if (!ie || !modal || saving) return
    setSaving(true)
    try {
      if (modal === 'recharge') {
        const kg = parseFloat(modalVal)
        if (!isNaN(kg) && kg > 0) {
          await inst.addRechargeAbrasif(ie.id, kg, user?.id, modalNote || undefined)
          showToast(`Recharge de ${kg} kg enregistrée`)
        }
      } else if (modal === 'plein') {
        const L = parseFloat(modalVal)
        if (!isNaN(L) && L > 0) {
          await inst.addPleinGNR(ie.id, L, user?.id, modalNote || undefined)
          showToast(`Plein de ${L} L enregistré`)
        }
      } else if (modal === 'anomalie') {
        await inst.addAnomalie(ie.id, 'autre', modalVal, 'moyenne', user?.id)
        showToast('Anomalie déclarée')
      }
      setModal(null); setModalVal(''); setModalNote('')
    } finally {
      setSaving(false)
    }
  }

  const backUrl = `/chef/installation/vue${wsid || instId ? '?' : ''}${wsid ? `wsid=${wsid}` : ''}${wsid && instId ? '&' : ''}${instId ? `inst=${instId}` : ''}`

  const canSubmit = modal === 'anomalie' ? modalVal.trim().length > 0 : parseFloat(modalVal) > 0

  /* ── Chargement ── */
  if (inst.loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', flexDirection: 'column', gap: 12, background: '#f0f5f9' }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <style>{'@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}'}</style>
    </div>
  )

  if (!ie) return (
    <div style={{ padding: 32, textAlign: 'center', background: '#f0f5f9', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <p style={{ color: '#94a3b8', margin: '0 0 16px' }}>Équipement introuvable.</p>
      <button onClick={() => navigate(backUrl)}
        style={{ color: '#3FA0D6', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem' }}>
        ← Retour à l'installation
      </button>
    </div>
  )

  return (
    <div style={{ background: '#f0f5f9', fontFamily: 'system-ui,-apple-system,sans-serif', margin: '-1rem', minHeight: 'calc(100% + 2rem)', paddingBottom: 80 }}>

      {/* ── Header ── */}
      <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        <button onClick={() => navigate(backUrl)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3, color: '#64748b', fontSize: '0.82rem', fontWeight: 700, padding: '4px 0', flexShrink: 0 }}>
          <ChevronLeft size={16} /> Retour
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '1rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nom}</p>
          <p style={{ margin: 0, fontSize: '0.7rem', color: '#94a3b8' }}>{inst.installation?.nom ?? 'Installation'}</p>
        </div>
        <span style={{ flexShrink: 0, fontSize: '0.65rem', fontWeight: 800, color: niveauColor, background: `${niveauColor}18`, border: `1px solid ${niveauColor}44`, borderRadius: 99, padding: '3px 10px' }}>
          {etat?.niveau === 'danger' ? 'ALERTE' : etat?.niveau === 'warning' ? 'ATTENTION' : 'OK'}
        </span>
        <button onClick={() => inst.refresh()} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 0, flexShrink: 0 }}>
          <RefreshCw size={14} color="#94a3b8" />
        </button>
      </header>

      <div style={{ padding: '20px 20px 16px', maxWidth: 560, margin: '0 auto' }}>

        {/* ── Photo + jauge ── */}
        <div style={{ background: '#fff', borderRadius: 20, boxShadow: '0 2px 16px rgba(0,0,0,0.07)', overflow: 'hidden', marginBottom: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '28px 20px 20px', background: `linear-gradient(180deg, ${niveauColor}0a 0%, #fff 60%)` }}>
            <img src={photo} alt={nom} style={{ height: 150, objectFit: 'contain', filter: 'drop-shadow(0 8px 24px rgba(0,0,0,0.18))' }} />

            {/* Jauge circulaire */}
            {(() => {
              const sz = 118, r = 44, sw = 11, cx = sz / 2, cy = sz / 2
              const circ  = 2 * Math.PI * r
              const offset = circ * (1 - Math.min(100, Math.max(0, niveau)) / 100)
              return (
                <div style={{ position: 'relative', marginTop: 18 }}>
                  <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`} style={{ transform: 'rotate(-90deg)' }}>
                    <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={sw} />
                    <circle cx={cx} cy={cy} r={r} fill="none" stroke={niveauColor} strokeWidth={sw}
                      strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
                      style={{ transition: 'stroke-dashoffset 1.2s ease' }} />
                  </svg>
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <span style={{ fontSize: '2rem', fontWeight: 900, color: niveauColor, lineHeight: 1 }}>{niveau}</span>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>%</span>
                  </div>
                </div>
              )
            })()}

            <p style={{ margin: '10px 0 0', fontSize: '0.8rem', fontWeight: 700, color: niveauColor, textAlign: 'center', lineHeight: 1.4 }}>{levelLabel}</p>
          </div>
        </div>

        {/* ── Sert à ── */}
        {sbPartagees.length > 0 && (
          <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', padding: '14px 16px', marginBottom: 14 }}>
            <p style={{ margin: '0 0 10px', fontSize: '0.6rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              <TypeIcon size={10} style={{ display: 'inline', marginRight: 5, verticalAlign: 'middle' }} />
              Sert à {sbPartagees.length > 1 ? `${sbPartagees.length} sableuses` : '1 sableuse'}
            </p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {sbPartagees.map(sb => {
                const active = inst.isActive(sb.id)
                return (
                  <span key={sb.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, background: active ? '#f0fdf4' : '#f8fafc', border: `1.5px solid ${active ? '#86efac' : '#e2e8f0'}`, borderRadius: 99, padding: '5px 14px' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: active ? '#16a34a' : '#cbd5e1', flexShrink: 0 }} />
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#334155' }}>{sb.equipements?.nom ?? 'Sableuse'}</span>
                  </span>
                )
              })}
            </div>
          </div>
        )}

        {/* ── Actions ── */}
        <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', padding: '14px 16px', marginBottom: 14 }}>
          <p style={{ margin: '0 0 10px', fontSize: '0.6rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Actions</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {type === 'tremie' && (
              <button onClick={() => { setModalVal(''); setModalNote(''); setModal('recharge') }}
                style={{ padding: '12px 16px', background: '#f0fdf4', border: '1.5px solid #86efac', color: '#16a34a', borderRadius: 10, fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
                <Droplet size={15} /> Recharger abrasif
              </button>
            )}
            {type === 'compresseur' && (
              <button onClick={() => { setModalVal(''); setModalNote(''); setModal('plein') }}
                style={{ padding: '12px 16px', background: '#f0f9ff', border: '1.5px solid #bae6fd', color: '#0369a1', borderRadius: 10, fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
                <Fuel size={15} /> Faire le plein GNR
              </button>
            )}
            <button onClick={() => { setModalVal(''); setModal('anomalie') }}
              style={{ padding: '12px 16px', background: '#fff7ed', border: '1.5px solid #fed7aa', color: '#c2410c', borderRadius: 10, fontWeight: 800, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
              <AlertTriangle size={15} /> Signaler une anomalie
            </button>
          </div>
        </div>

        {/* ── Historique ── */}
        <div style={{ background: '#fff', borderRadius: 14, boxShadow: '0 2px 10px rgba(0,0,0,0.05)', padding: '14px 16px' }}>
          <p style={{ margin: '0 0 12px', fontSize: '0.6rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Historique récent</p>
          {events.length === 0
            ? <p style={{ margin: 0, fontSize: '0.8rem', color: '#cbd5e1', textAlign: 'center', padding: '8px 0' }}>Pas encore d'événements.</p>
            : events.map((ev, i) => (
              <div key={ev.id} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', paddingBottom: i < events.length - 1 ? 10 : 0, marginBottom: i < events.length - 1 ? 10 : 0, borderBottom: i < events.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: ev.color, flexShrink: 0, marginTop: 5 }} />
                <div style={{ flex: 1 }}>
                  <p style={{ margin: 0, fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>{ev.label}</p>
                  <p style={{ margin: '1px 0 0', fontSize: '0.62rem', color: '#94a3b8' }}>{fmtDate(ev.at)}</p>
                </div>
              </div>
            ))
          }
        </div>

      </div>

      {/* ── Bottom sheet modal ── */}
      {modal && (
        <div onClick={() => setModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: '20px 20px 0 0', padding: '20px 20px 32px', width: '100%', maxWidth: 480, boxShadow: '0 -4px 30px rgba(0,0,0,0.15)' }}>
            <div style={{ width: 40, height: 4, borderRadius: 99, background: '#e2e8f0', margin: '0 auto 16px' }} />
            <p style={{ margin: '0 0 16px', fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>
              {modal === 'recharge' ? `Recharge abrasif — ${nom}` : modal === 'plein' ? `Plein GNR — ${nom}` : `Anomalie — ${nom}`}
            </p>

            {modal !== 'anomalie' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#64748b', marginBottom: 4 }}>
                    {modal === 'recharge' ? 'Quantité ajoutée (kg)' : 'Litres ajoutés (L)'}
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input type="number" min="1" step="any" value={modalVal} onChange={e => setModalVal(e.target.value)} autoFocus
                      style={{ width: '100%', padding: '10px 44px 10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: '1rem', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }} />
                    <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: '0.82rem', color: '#94a3b8', fontWeight: 700 }}>
                      {modal === 'recharge' ? 'kg' : 'L'}
                    </span>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#64748b', marginBottom: 4 }}>Note (optionnel)</label>
                  <input type="text" value={modalNote} onChange={e => setModalNote(e.target.value)} placeholder="ex : plein matin"
                    style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: '0.9rem', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }} />
                </div>
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#64748b', marginBottom: 4 }}>Description *</label>
                <textarea value={modalVal} onChange={e => setModalVal(e.target.value)} autoFocus placeholder="Décrivez l'anomalie…"
                  style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: 10, fontSize: '0.9rem', fontFamily: 'inherit', outline: 'none', height: 90, resize: 'vertical', boxSizing: 'border-box' }} />
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button onClick={() => setModal(null)}
                style={{ flex: 1, padding: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, fontSize: '0.82rem', fontWeight: 700, color: '#64748b', cursor: 'pointer' }}>
                Annuler
              </button>
              <button onClick={submitAction} disabled={saving || !canSubmit}
                style={{ flex: 2, padding: '12px', borderRadius: 10, fontSize: '0.82rem', fontWeight: 800, background: canSubmit && !saving ? '#3FA0D6' : '#e2e8f0', color: canSubmit && !saving ? '#fff' : '#94a3b8', border: 'none', cursor: canSubmit && !saving ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                {saving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={14} />}
                Enregistrer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#0f172a', color: '#fff', borderRadius: 10, padding: '10px 20px', fontSize: '0.82rem', fontWeight: 700, zIndex: 2000, boxShadow: '0 8px 30px rgba(0,0,0,0.25)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 7 }}>
          <Check size={14} /> {toast}
        </div>
      )}

      <style>{'@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}'}</style>
    </div>
  )
}
