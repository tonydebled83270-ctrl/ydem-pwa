import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useInstallation } from '@/hooks/useInstallation'
import {
  AlertTriangle, Bell, RefreshCw, Plus, Play, Square,
  LayoutGrid, Layers, Wind, History, FileText, Package,
  Settings, ChevronRight, HardHat, MapPin, User,
  Clock, Droplets, Zap, Wifi, Loader, X, Check,
  Fuel, Droplet, LogOut,
} from 'lucide-react'
import logoYdem from '@/assets/logo-ydem.png'

/* ═══════════════════════════ TYPES ═══════════════════════════ */
type SbStatus = 'running' | 'stopped' | 'paused'
type ModalState =
  | { kind: 'recharge'; ieId: string; nom: string }
  | { kind: 'plein_gnr'; ieId: string }
  | { kind: 'anomalie'; ieId: string | null; nom: string }
  | { kind: 'stopper_tout' }
  | null

/* ══════════════════════ DÉMO ════════════════════════ */
const DEMO_SABLEUSES = [
  { id: 'd1', nom: 'Sableuse 1', debit: 180 },
  { id: 'd2', nom: 'Sableuse 2', debit: 180 },
  { id: 'd3', nom: 'Sableuse 3', debit: 180 },
  { id: 'd4', nom: 'Sableuse 4', debit: null },
]
const DEMO_TREMIE_INIT = 2500
const DEMO_GNR_INIT    = 300
const DEMO_GNR_RATES   = [8, 18, 28, 36, 44]

/* ═══════════════════════ UTILITAIRES ══════════════════════════ */
function levelColor(pct: number) {
  return pct > 40 ? '#16a34a' : pct > 20 ? '#f59e0b' : '#ef4444'
}
function fmtH(h: number): string {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60)
  if (h < 0.017) return '< 1 min'
  if (hh === 0) return `${mm} min`
  return mm > 0 ? `${hh}h${String(mm).padStart(2, '0')}` : `${hh}h`
}

/* ═══════════════════════ COMPOSANTS ═══════════════════════════ */
function Bar({ pct, color }: { pct: number; color: string }) {
  return (
    <div style={{ height: 7, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, pct))}%`, background: color, borderRadius: 999, transition: 'width 1s ease' }} />
    </div>
  )
}

function Badge({ status }: { status: SbStatus | 'ok' }) {
  const m = {
    running: { bg: '#f0fdf4', border: '#bbf7d0', color: '#16a34a', dot: '#16a34a', label: 'En marche' },
    ok:      { bg: '#f0fdf4', border: '#bbf7d0', color: '#16a34a', dot: '#16a34a', label: 'OK' },
    paused:  { bg: '#fffbeb', border: '#fde68a', color: '#d97706', dot: '#d97706', label: 'En pause' },
    stopped: { bg: '#f8fafc', border: '#e2e8f0', color: '#94a3b8', dot: '#cbd5e1', label: 'Arrêt' },
  }
  const c = m[status]
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: c.bg, border: `1px solid ${c.border}`, color: c.color, borderRadius: 999, padding: '3px 9px', fontSize: '0.68rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      {c.label}
    </span>
  )
}

function SectionTitle({ children }: { children: string }) {
  return <p style={{ margin: '0 0 10px', fontSize: '0.65rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.12em' }}>{children}</p>
}

function ActionBtn({ onClick, color, icon: Icon, label }: {
  onClick: () => void; color: string; icon: React.ElementType; label: string
}) {
  return (
    <button onClick={onClick} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: '#f8fafc', border: `1px solid ${color}30`, color, borderRadius: 6, padding: '5px 9px', fontSize: '0.67rem', fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap' }}>
      <Icon size={10} />{label}
    </button>
  )
}

/* ── Sidebar ── */
function Sidebar({ navigate, site, userName }: { navigate: (p: string) => void; site: string; userName?: string }) {
  const nav = [
    { Icon: LayoutGrid,    l: "Vue d'ensemble",  p: '/chef/installation/vue',  on: true,  soon: false },
    { Icon: Layers,        l: 'Trémies',         p: '',                        on: false, soon: true  },
    { Icon: Wind,          l: 'Chaînes sablage', p: '',                        on: false, soon: true  },
    { Icon: Package,       l: 'Consommables',    p: '/chef/consommables',      on: false, soon: false },
    { Icon: History,       l: 'Historique',      p: '',                        on: false, soon: true  },
    { Icon: AlertTriangle, l: 'Alertes',         p: '',                        on: false, soon: true  },
    { Icon: FileText,      l: 'Rapports',        p: '/chef/rapport',           on: false, soon: false },
    { Icon: Settings,      l: 'Paramètres',      p: '/chef/installation/parc', on: false, soon: false },
  ]
  return (
    <aside style={{ width: 192, flexShrink: 0, background: '#1a3050', display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '14px 16px 12px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <img src={logoYdem} alt="Ydem" style={{ height: 30, objectFit: 'contain', filter: 'brightness(0) invert(1)' }} />
      </div>
      <nav style={{ flex: 1, paddingTop: 6 }}>
        {nav.map(({ Icon, l, p, on, soon }) => (
          <button key={l}
            onClick={() => !soon && p && navigate(p)}
            disabled={soon}
            style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px', background: on ? 'rgba(63,160,214,0.15)' : 'transparent', border: 'none', boxShadow: on ? 'inset 3px 0 0 #3FA0D6' : 'none', color: on ? '#7dd3f8' : soon ? '#4a5f75' : '#8ea5bf', fontSize: '0.79rem', fontWeight: on ? 700 : 400, cursor: soon ? 'default' : 'pointer', textAlign: 'left', opacity: soon ? 0.6 : 1 }}>
            <Icon size={13} style={{ flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{l}</span>
            {soon && <span style={{ fontSize: '0.54rem', fontWeight: 700, color: '#4a5f75', background: 'rgba(255,255,255,0.06)', borderRadius: 3, padding: '1px 4px', flexShrink: 0 }}>bientôt</span>}
          </button>
        ))}
      </nav>
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', padding: '10px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
          <MapPin size={10} color="#3FA0D6" />
          <span style={{ fontSize: '0.6rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Site actif</span>
        </div>
        <button onClick={() => navigate('/chef/chantier')} style={{ width: '100%', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, color: '#94a3b8', fontSize: '0.76rem', padding: 0 }}>
          <HardHat size={12} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{site}</span>
          <ChevronRight size={11} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          <div style={{ width: 26, height: 26, borderRadius: '50%', background: '#3FA0D6', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <User size={13} color="#fff" />
          </div>
          <div>
            <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 600, color: '#cbd5e1' }}>Chef d'équipe</p>
            {userName && <p style={{ margin: 0, fontSize: '0.62rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 120 }}>{userName}</p>}
          </div>
        </div>
      </div>
    </aside>
  )
}

/* ── Panel stats droite ── */
function StatsPanel({ nbActive, total, alertesCount, navigate, isDemo, debitTotal, gnrPct, sessionH, onCloture, anyActive }: {
  nbActive: number; total: number; alertesCount: number; navigate: (p: string) => void
  isDemo: boolean; debitTotal: number; gnrPct: number; sessionH: number
  onCloture: () => void; anyActive: boolean
}) {
  return (
    <aside style={{ width: 196, flexShrink: 0, background: '#f8fafc', borderLeft: '1px solid #e2e8f0', padding: '14px 12px', display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '16px 14px', boxShadow: '0 1px 4px rgba(0,0,0,0.05)' }}>
        <p style={{ margin: '0 0 4px', fontSize: '0.61rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Sableuses actives</p>
        <p style={{ margin: 0, fontSize: '2.6rem', fontWeight: 900, lineHeight: 1, color: nbActive > 0 ? '#3FA0D6' : '#cbd5e1' }}>
          {nbActive}<span style={{ fontSize: '1.1rem', color: '#cbd5e1', fontWeight: 400 }}>/{total}</span>
        </p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 7 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: nbActive > 0 ? '#16a34a' : '#cbd5e1', boxShadow: nbActive > 0 ? '0 0 0 3px rgba(22,163,74,0.2)' : 'none' }} />
          <span style={{ fontSize: '0.7rem', color: nbActive > 0 ? '#16a34a' : '#94a3b8', fontWeight: 600 }}>
            {nbActive > 0 ? 'En fonctionnement' : 'Toutes arrêtées'}
          </span>
        </div>
      </div>

      {alertesCount > 0 && (
        <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 12, padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
            <AlertTriangle size={13} color="#ef4444" />
            <p style={{ margin: 0, fontSize: '0.61rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Alertes actives</p>
          </div>
          <p style={{ margin: 0, fontSize: '2rem', fontWeight: 900, color: '#ef4444', lineHeight: 1 }}>{alertesCount}</p>
        </div>
      )}

      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12, padding: '12px 14px' }}>
        <p style={{ margin: '0 0 10px', fontSize: '0.61rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.08em', fontWeight: 700 }}>Session en cours</p>
        {[
          { Icon: Droplets, label: 'Débit total',  value: debitTotal > 0 ? `${debitTotal} kg/h` : '—' },
          { Icon: Clock,    label: 'Durée session', value: sessionH > 0 ? fmtH(sessionH) : '—' },
          { Icon: Zap,      label: 'GNR restant',   value: `${gnrPct} %` },
        ].map(({ Icon, label, value }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
            <div style={{ width: 24, height: 24, borderRadius: 6, background: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={12} color="#3FA0D6" />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: '0.6rem', color: '#94a3b8' }}>{label}</p>
              <p style={{ margin: 0, fontSize: '0.77rem', fontWeight: 700, color: '#0f172a' }}>{value}</p>
            </div>
          </div>
        ))}
      </div>

      {!isDemo && anyActive && (
        <button onClick={onCloture} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: '#fff', color: '#ef4444', border: '1.5px solid #fca5a5', borderRadius: 10, padding: '10px', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
          <LogOut size={13} /> Clôturer la journée
        </button>
      )}

      {isDemo && (
        <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: '10px 12px' }}>
          <p style={{ margin: '0 0 4px', fontSize: '0.65rem', fontWeight: 800, color: '#c2410c', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Mode démo</p>
          <p style={{ margin: 0, fontSize: '0.68rem', color: '#ea580c', lineHeight: 1.4 }}>Données simulées. Créez une installation pour activer le suivi réel.</p>
        </div>
      )}

      <button onClick={() => navigate('/chef/installation/creer')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: 10, padding: '11px', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
        <Plus size={13} /> {isDemo ? 'Créer installation' : 'Nouvelle install.'}
      </button>
    </aside>
  )
}

/* ── Modal d'action ── */
function Modal({ modal, onClose, onSubmit, saving, val, setVal, note, setNote, anoType, setAnoType, anoSev, setAnoSev }: {
  modal: ModalState; onClose: () => void; onSubmit: () => void; saving: boolean
  val: string; setVal: (v: string) => void; note: string; setNote: (v: string) => void
  anoType: string; setAnoType: (v: string) => void; anoSev: string; setAnoSev: (v: string) => void
}) {
  if (!modal) return null
  const inp = { width: '100%', padding: '8px 10px', border: '1.5px solid #e2e8f0', borderRadius: 8, fontSize: '0.85rem', boxSizing: 'border-box' as const, outline: 'none', fontFamily: 'inherit' }
  const lbl = { display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#64748b', marginBottom: 4 } as const

  let title = ''
  if (modal.kind === 'recharge')    title = `Recharge abrasif — ${modal.nom}`
  if (modal.kind === 'plein_gnr')   title = 'Plein GNR compresseur'
  if (modal.kind === 'anomalie')    title = `Anomalie — ${modal.nom}`
  if (modal.kind === 'stopper_tout') title = 'Clôturer la journée'

  const canSubmit = modal.kind === 'stopper_tout' ? true
    : modal.kind === 'anomalie' ? val.trim().length > 0
    : parseFloat(val) > 0

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: '#fff', borderRadius: 16, padding: '24px 22px', width: '100%', maxWidth: 340, boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem', color: '#0f172a' }}>{title}</p>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}><X size={16} color="#94a3b8" /></button>
        </div>

        {modal.kind === 'stopper_tout' && (
          <p style={{ margin: '0 0 20px', fontSize: '0.83rem', color: '#64748b', lineHeight: 1.5 }}>
            Toutes les sableuses actives seront arrêtées et leurs sessions enregistrées. Confirmez pour clôturer la journée.
          </p>
        )}

        {(modal.kind === 'recharge' || modal.kind === 'plein_gnr') && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={lbl}>{modal.kind === 'recharge' ? 'Quantité ajoutée (kg)' : 'Litres ajoutés (L)'}</label>
              <div style={{ position: 'relative' }}>
                <input type="number" min="1" step="any" value={val} onChange={e => setVal(e.target.value)} autoFocus style={inp} />
                <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>{modal.kind === 'recharge' ? 'kg' : 'L'}</span>
              </div>
            </div>
            <div>
              <label style={lbl}>Note (optionnel)</label>
              <input type="text" value={note} onChange={e => setNote(e.target.value)} placeholder="ex : recharge matin" style={inp} />
            </div>
          </div>
        )}

        {modal.kind === 'anomalie' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <label style={lbl}>Type d'anomalie</label>
              <select value={anoType} onChange={e => setAnoType(e.target.value)} style={inp}>
                <option value="bouchage">Bouchage</option>
                <option value="fuite">Fuite</option>
                <option value="pression_faible">Pression trop faible</option>
                <option value="arret_inopiné">Arrêt inopiné</option>
                <option value="seau_plein">Seau dépoussiéreur plein</option>
                <option value="autre">Autre</option>
              </select>
            </div>
            <div>
              <label style={lbl}>Gravité</label>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['faible', 'moyenne', 'critique'] as const).map(s => (
                  <button key={s} onClick={() => setAnoSev(s)} style={{ flex: 1, padding: '6px', borderRadius: 7, border: '1.5px solid', borderColor: anoSev === s ? (s === 'critique' ? '#ef4444' : s === 'moyenne' ? '#f59e0b' : '#16a34a') : '#e2e8f0', background: anoSev === s ? (s === 'critique' ? '#fef2f2' : s === 'moyenne' ? '#fffbeb' : '#f0fdf4') : '#fff', color: s === 'critique' ? '#dc2626' : s === 'moyenne' ? '#d97706' : '#16a34a', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize' }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label style={lbl}>Description *</label>
              <textarea value={val} onChange={e => setVal(e.target.value)} placeholder="Décrivez l'anomalie…" autoFocus style={{ ...inp, height: 80, resize: 'vertical' }} />
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
          <button onClick={onClose} style={{ flex: 1, padding: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 9, fontSize: '0.8rem', fontWeight: 700, color: '#64748b', cursor: 'pointer' }}>
            Annuler
          </button>
          <button onClick={onSubmit} disabled={saving || !canSubmit} style={{ flex: 2, padding: '10px', borderRadius: 9, fontSize: '0.8rem', fontWeight: 800, background: canSubmit && !saving ? (modal.kind === 'stopper_tout' ? '#ef4444' : '#3FA0D6') : '#e2e8f0', color: canSubmit && !saving ? '#fff' : '#94a3b8', border: 'none', cursor: canSubmit && !saving ? 'pointer' : 'not-allowed', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            {saving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Check size={14} />}
            {modal.kind === 'stopper_tout' ? 'Clôturer' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ══════════════════════════ PAGE PRINCIPALE ══════════════════════════ */
export default function VueInstallationPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [worksiteId, setWorksiteId] = useState<string | null>(null)
  const [siteName,   setSiteName]   = useState('Chantier Naval')
  const [now, setNow] = useState(new Date())

  const [modal,        setModal]        = useState<ModalState>(null)
  const [modalVal,     setModalVal]     = useState('')
  const [modalNote,    setModalNote]    = useState('')
  const [modalAnoType, setModalAnoType] = useState('autre')
  const [modalAnoSev,  setModalAnoSev]  = useState('moyenne')
  const [saving,       setSaving]       = useState(false)
  const [toast,        setToast]        = useState<{ msg: string; ok: boolean } | null>(null)
  const [journeeActive, setJourneeActive] = useState(false)

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok })
    setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    if (!user?.id) return
    supabase.from('users').select('current_worksite_id').eq('id', user.id).maybeSingle()
      .then(({ data }) => {
        if (data?.current_worksite_id) {
          setWorksiteId(data.current_worksite_id)
          supabase.from('worksites').select('name').eq('id', data.current_worksite_id).maybeSingle()
            .then(({ data: ws }) => { if (ws?.name) setSiteName(ws.name) })
        }
      })
  }, [user?.id])

  const inst = useInstallation(worksiteId)
  const isDemo = !inst.installation && !inst.loading

  /* Vérifier si une journée est en cours aujourd'hui */
  useEffect(() => {
    if (!inst.installation) { setJourneeActive(false); return }
    const today = new Date().toISOString().slice(0, 10)
    supabase.from('journees_installation').select('id, heure_fin')
      .eq('installation_id', inst.installation.id).eq('date', today).maybeSingle()
      .then(({ data }) => { setJourneeActive(!!data && !data.heure_fin) })
  }, [inst.installation?.id])

  /* ── État démo local ── */
  const [demoStatus, setDemoStatus] = useState<Record<string, boolean>>({ d1: true, d2: true, d3: true, d4: false })
  const [demoStartTimes] = useState<Record<string, number>>(() => {
    const t = Date.now()
    return { d1: t - 3.5 * 3600_000, d2: t - 3.5 * 3600_000, d3: t - 3.5 * 3600_000 }
  })

  const time = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  /* ══════════════════════════════════════
     DONNÉES AFFICHÉES
  ══════════════════════════════════════ */
  type SableuseRow = { id: string; ieId: string; nom: string; status: SbStatus; debit: number|null; chaine: string|null; todayH: number }

  const sableuses: SableuseRow[] = isDemo
    ? DEMO_SABLEUSES.map((d, i) => ({
        id: d.id, ieId: d.id,
        nom: d.nom,
        status: demoStatus[d.id] ? 'running' : 'stopped',
        debit: demoStatus[d.id] ? d.debit : null,
        chaine: demoStatus[d.id] ? `Chaîne ${i + 1}` : null,
        todayH: demoStatus[d.id] && demoStartTimes[d.id] ? (Date.now() - demoStartTimes[d.id]) / 3_600_000 : 0,
      }))
    : inst.sableuses.map((ie, i) => ({
        id: ie.id, ieId: ie.id,
        nom: ie.equipements?.nom ?? `Sableuse ${i + 1}`,
        status: inst.isActive(ie.id) ? 'running' : 'stopped',
        debit: inst.isActive(ie.id) ? (ie.equipements?.debit_abrasif_kg_h ?? null) : null,
        chaine: `Chaîne ${String.fromCharCode(65 + i)}`,
        todayH: inst.sableuseDureeTodayH(ie.id),
      }))

  const nbActive = sableuses.filter(s => s.status === 'running').length

  /* Trémies */
  type TremieRow = { id: string; ieId: string; nom: string; pct: number; tonnes: number; abrasif: string }

  const tremies: TremieRow[] = isDemo ? (() => {
    const calc = (ids: string[]) => {
      const consumed = ids.reduce((s, id) => {
        if (demoStartTimes[id] && demoStatus[id]) s += (Date.now() - demoStartTimes[id]) / 3_600_000 * 180
        return s
      }, 0)
      const r = Math.max(0, DEMO_TREMIE_INIT - consumed)
      return { pct: Math.round((r / DEMO_TREMIE_INIT) * 100), tonnes: r / 1000 }
    }
    const t1 = calc(['d1', 'd2']), t2 = calc(['d3', 'd4'])
    return [
      { id: 't1', ieId: 't1', nom: 'Trémie 1', ...t1, abrasif: 'Garnet' },
      { id: 't2', ieId: 't2', nom: 'Trémie 2', ...t2, abrasif: 'Garnet' },
    ]
  })() : inst.tremies.map((ie, idx) => {
    const recharges = inst.rechargesAbrasif.filter(r => r.installation_equipement_id === ie.id).reduce((s, r) => s + r.kg_ajoutes, 0)
    const initial = (ie.quantite_abrasif_depart ?? 0) + recharges
    const remaining = inst.tremieKgRestant(ie.id)
    return {
      id: ie.id, ieId: ie.id,
      nom: ie.equipements?.nom ?? `Trémie ${idx + 1}`,
      pct: initial > 0 ? Math.round((remaining / initial) * 100) : 0,
      tonnes: remaining / 1000,
      abrasif: ie.equipements?.abrasif_type ?? 'Garnet',
    }
  })

  /* Compresseur */
  const cmpIE = inst.compresseurs[0]
  const gnrInitL = cmpIE?.niveau_gnr_depart ?? DEMO_GNR_INIT
  const gnrRestL = isDemo ? (() => {
    const elapsedH = demoStartTimes.d1 ? (Date.now() - demoStartTimes.d1) / 3_600_000 : 0
    return Math.max(0, DEMO_GNR_INIT - elapsedH * DEMO_GNR_RATES[Math.min(nbActive, DEMO_GNR_RATES.length - 1)])
  })() : (cmpIE ? inst.gnrLitresRestant(cmpIE.id) : DEMO_GNR_INIT)
  const gnrPct = Math.round((gnrRestL / (gnrInitL || DEMO_GNR_INIT)) * 100)
  const gnrRate = DEMO_GNR_RATES[Math.min(nbActive, DEMO_GNR_RATES.length - 1)]
  const gnrAutonomieH = isDemo
    ? (gnrRate > 0 ? Math.round(gnrRestL / gnrRate) : 99)
    : Math.round(inst.gnrAutonomieH(cmpIE?.id ?? '') ?? 0)
  const compresseurNom = cmpIE?.equipements?.nom ?? 'Compresseur 12/235'

  /* Dépoussiéreur */
  const depIE = inst.depoussiéreurs[0]
  const bucketKg = depIE?.equipements?.volume_seau ?? 150
  const abrasifConsumedKg = isDemo
    ? DEMO_SABLEUSES.reduce((s, d) => demoStartTimes[d.id] && demoStatus[d.id] && d.debit ? s + (Date.now() - demoStartTimes[d.id]) / 3_600_000 * d.debit : s, 0)
    : Math.max(0, inst.abrasifDispo - inst.abrasifKgRestant)
  const depFillPct = Math.min(100, Math.round((abrasifConsumedKg / bucketKg) * 100))
  const depNom = depIE?.equipements?.nom ?? 'Dépoussiéreur 22 KW'

  const debitTotal = sableuses.filter(s => s.status === 'running').reduce((s, sb) => s + (sb.debit ?? 180), 0)
  const sessionH = isDemo
    ? (demoStartTimes.d1 ? (Date.now() - demoStartTimes.d1) / 3_600_000 : 0)
    : inst.sableuses.reduce((max, sb) => Math.max(max, inst.sableuseDureeH(sb.id)), 0)

  /* Alertes */
  const alerts = [
    ...tremies.filter(t => t.pct < 20).map(t => ({ id: t.id, level: 'danger' as const, msg: `${t.nom} — niveau critique : ${t.pct}%` })),
    ...tremies.filter(t => t.pct >= 20 && t.pct < 35).map(t => ({ id: `${t.id}_w`, level: 'warning' as const, msg: `${t.nom} — niveau bas : ${t.pct}%` })),
    ...(gnrPct < 20 ? [{ id: 'gnr_d', level: 'danger' as const, msg: `GNR critique — autonomie ≈ ${gnrAutonomieH} h` }] : []),
    ...(gnrPct >= 20 && gnrPct < 35 ? [{ id: 'gnr_w', level: 'warning' as const, msg: `GNR bas — autonomie ≈ ${gnrAutonomieH} h` }] : []),
    ...(depFillPct > 85 ? [{ id: 'dep_d', level: 'danger' as const, msg: `Dépoussiéreur — seau presque plein : ${depFillPct}%` }] : []),
  ]
  const alertesCount = inst.alertesCount + alerts.length

  /* ── Actions ── */
  function toggleSableuse(id: string) {
    if (isDemo) { setDemoStatus(p => ({ ...p, [id]: !p[id] })); return }
    if (inst.isActive(id)) inst.stopSableuse(id); else inst.startSableuse(id)
  }

  function openModal(m: ModalState) {
    setModalVal(''); setModalNote(''); setModalAnoType('autre'); setModalAnoSev('moyenne')
    setModal(m)
  }

  async function submitModal() {
    if (!modal || saving) return
    if (isDemo) {
      setModal(null)
      showToast('Mode démo — créez une installation pour enregistrer', false)
      return
    }
    setSaving(true)
    try {
      if (modal.kind === 'recharge') {
        const kg = parseFloat(modalVal)
        if (!isNaN(kg) && kg > 0) { await inst.addRechargeAbrasif(modal.ieId, kg, user?.id, modalNote || undefined); showToast(`Recharge de ${kg} kg enregistrée`) }
      } else if (modal.kind === 'plein_gnr') {
        const L = parseFloat(modalVal)
        if (!isNaN(L) && L > 0) { await inst.addPleinGNR(modal.ieId, L, user?.id, modalNote || undefined); showToast(`Plein de ${L} L enregistré`) }
      } else if (modal.kind === 'anomalie') {
        await inst.addAnomalie(modal.ieId, modalAnoType, modalVal, modalAnoSev, user?.id)
        showToast('Anomalie déclarée')
      } else if (modal.kind === 'stopper_tout') {
        await inst.stopAll()
        showToast('Journée clôturée — toutes les sableuses arrêtées')
      }
      setModal(null)
    } finally {
      setSaving(false)
    }
  }

  /* ── Chargement ── */
  if (inst.loading) return (
    <div style={{ minHeight: '100svh', background: '#f0f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>Chargement…</p>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  return (
    <div style={{ display: 'flex', height: '100svh', background: '#f0f5f9', overflow: 'hidden', fontFamily: 'system-ui,-apple-system,sans-serif' }}>

      <Sidebar navigate={navigate} site={siteName} userName={user?.name} />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>

        {/* Header */}
        <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0, boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>
              {isDemo ? 'Suivi matériel — Démo' : (inst.installation?.nom ?? 'Suivi matériel')}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <p style={{ margin: 0, fontSize: '0.72rem', color: '#94a3b8' }}>Chaîne de sablage — {siteName}</p>
              {isDemo
                ? <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#c2410c', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 4, padding: '1px 5px' }}>DÉMO</span>
                : <><Wifi size={11} color="#16a34a" /><span style={{ fontSize: '0.62rem', color: '#16a34a', fontWeight: 600 }}>Connecté</span></>
              }
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '6px 12px' }}>
            <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Aujourd'hui</span>
            <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a' }}>{time}</span>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#16a34a' }} />
          </div>
          <button title="Actualiser" onClick={() => inst.refresh()} style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0, padding: 4 }}>
            <RefreshCw size={15} color="#94a3b8" />
          </button>
          <button
            onClick={() => {
              const el = document.getElementById('install-alerts')
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
              else navigate('/chef/signalements')
            }}
            title={alertesCount > 0 ? `${alertesCount} alerte${alertesCount > 1 ? 's' : ''}` : 'Alertes'}
            style={{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0, padding: 4 }}
          >
            <Bell size={17} color={alertesCount > 0 ? '#ef4444' : '#94a3b8'} />
            {alertesCount > 0 && (
              <span style={{ position: 'absolute', top: -1, right: -1, background: '#ef4444', color: '#fff', borderRadius: 999, fontSize: '0.5rem', fontWeight: 800, minWidth: '0.8rem', height: '0.8rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{alertesCount}</span>
            )}
          </button>
        </header>

        {/* Bandeau journée en cours */}
        {journeeActive && (
          <div style={{ background: '#f0fdf4', borderBottom: '1px solid #bbf7d0', padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#16a34a', boxShadow: '0 0 0 3px rgba(22,163,74,0.25)', flexShrink: 0 }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#166534', flex: 1 }}>
              Journée en cours — suivi terrain actif
            </span>
            <button onClick={() => navigate('/chef/installation/terrain')}
              style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#16a34a', color: '#fff', border: 'none', borderRadius: 7, padding: '6px 14px', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Aller au terrain →
            </button>
          </div>
        )}

        {/* Bandeau démarrage si installation active mais pas de journée */}
        {!isDemo && !journeeActive && inst.installation && (
          <div style={{ background: '#eff6ff', borderBottom: '1px solid #bfdbfe', padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <span style={{ fontSize: '0.8rem', color: '#1e40af', flex: 1 }}>
              Journée pas encore démarrée aujourd'hui.
            </span>
            <button onClick={() => navigate('/chef/installation/demarrage')}
              style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: 7, padding: '6px 14px', fontSize: '0.78rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Démarrer la journée →
            </button>
          </div>
        )}

        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>

          {/* ═════════════ CONTENU PRINCIPAL ═════════════ */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '18px 20px 36px' }}>

            {alerts.length > 0 && (
              <div id="install-alerts" style={{ marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {alerts.map(a => (
                  <div key={a.id} style={{ background: a.level === 'danger' ? '#fef2f2' : '#fffbeb', border: `1px solid ${a.level === 'danger' ? '#fca5a5' : '#fde68a'}`, borderRadius: 10, padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <AlertTriangle size={14} color={a.level === 'danger' ? '#ef4444' : '#d97706'} />
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: a.level === 'danger' ? '#dc2626' : '#b45309' }}>{a.msg}</span>
                  </div>
                ))}
              </div>
            )}

            {/* ══ CONTENEUR + TRÉMIES ══ */}
            <SectionTitle>Conteneur & Trémies</SectionTitle>
            <div style={{ display: 'flex', gap: 12, marginBottom: 18, alignItems: 'stretch' }}>

              {/* Trémie 1 */}
              {tremies[0] && (
                <div style={{ width: 158, flexShrink: 0, background: '#fff', borderRadius: 14, border: `1.5px solid ${tremies[0].pct < 25 ? '#fca5a5' : '#e2e8f0'}`, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
                  <div style={{ height: 150, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9' }}>
                    <img src="/images/installation/tremie-inox.png" alt="Trémie inox" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 8 }} />
                  </div>
                  <div style={{ padding: '12px 14px' }}>
                    <p style={{ margin: '0 0 4px', fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{tremies[0].nom}</p>
                    <p style={{ margin: '0 0 6px', fontSize: '2.4rem', fontWeight: 900, color: levelColor(tremies[0].pct), lineHeight: 1 }}>
                      {tremies[0].pct}<span style={{ fontSize: '1rem', fontWeight: 600, color: '#94a3b8' }}> %</span>
                    </p>
                    <Bar pct={tremies[0].pct} color={levelColor(tremies[0].pct)} />
                    <p style={{ margin: '5px 0 6px', fontSize: '0.72rem', color: '#64748b' }}>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{tremies[0].tonnes.toFixed(2)} t</span> restantes
                    </p>
                    <span style={{ fontSize: '0.68rem', color: '#3FA0D6', fontWeight: 700 }}>{tremies[0].abrasif}</span>
                    <div style={{ marginTop: 8 }}>
                      <ActionBtn onClick={() => openModal({ kind: 'recharge', ieId: tremies[0].ieId, nom: tremies[0].nom })} color="#16a34a" icon={Droplet} label="Recharge abrasif" />
                    </div>
                  </div>
                </div>
              )}

              {/* Conteneur */}
              <div style={{ flex: 1, background: '#fff', borderRadius: 14, border: '1.5px solid #e2e8f0', boxShadow: '0 2px 12px rgba(0,0,0,0.08)', overflow: 'hidden' }}>
                <div style={{ height: 240, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9' }}>
                  <img src="/images/installation/conteneur-tremies.png" alt="Conteneur Ydem 10 pieds" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '10px 20px' }} />
                </div>
                <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <p style={{ margin: 0, fontWeight: 800, fontSize: '0.88rem', color: '#0f172a' }}>Conteneur Ydem 10 pieds</p>
                    <p style={{ margin: '2px 0 0', fontSize: '0.7rem', color: '#94a3b8' }}>2 trémies inox · {sableuses.length} sableuses Clemco 200 L</p>
                  </div>
                  <Badge status={nbActive > 0 ? 'running' : 'stopped'} />
                </div>
              </div>

              {/* Trémie 2 */}
              {tremies[1] && (
                <div style={{ width: 158, flexShrink: 0, background: '#fff', borderRadius: 14, border: `1.5px solid ${tremies[1].pct < 25 ? '#fca5a5' : '#e2e8f0'}`, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', overflow: 'hidden' }}>
                  <div style={{ height: 150, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9' }}>
                    <img src="/images/installation/tremie-inox.png" alt="Trémie inox" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 8 }} />
                  </div>
                  <div style={{ padding: '12px 14px' }}>
                    <p style={{ margin: '0 0 4px', fontSize: '0.68rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{tremies[1].nom}</p>
                    <p style={{ margin: '0 0 6px', fontSize: '2.4rem', fontWeight: 900, color: levelColor(tremies[1].pct), lineHeight: 1 }}>
                      {tremies[1].pct}<span style={{ fontSize: '1rem', fontWeight: 600, color: '#94a3b8' }}> %</span>
                    </p>
                    <Bar pct={tremies[1].pct} color={levelColor(tremies[1].pct)} />
                    <p style={{ margin: '5px 0 6px', fontSize: '0.72rem', color: '#64748b' }}>
                      <span style={{ fontWeight: 700, color: '#0f172a' }}>{tremies[1].tonnes.toFixed(2)} t</span> restantes
                    </p>
                    <span style={{ fontSize: '0.68rem', color: '#3FA0D6', fontWeight: 700 }}>{tremies[1].abrasif}</span>
                    <div style={{ marginTop: 8 }}>
                      <ActionBtn onClick={() => openModal({ kind: 'recharge', ieId: tremies[1].ieId, nom: tremies[1].nom })} color="#16a34a" icon={Droplet} label="Recharge abrasif" />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ══ SABLEUSES ══ */}
            <SectionTitle>Équipements de la chaîne</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 18 }}>
              {sableuses.map(sb => (
                <div key={sb.id} style={{ background: '#fff', borderRadius: 14, overflow: 'hidden', border: `1.5px solid ${sb.status === 'running' ? '#bbf7d0' : '#e2e8f0'}`, boxShadow: sb.status === 'running' ? '0 2px 10px rgba(22,163,74,0.12)' : '0 2px 6px rgba(0,0,0,0.05)' }}>
                  <div style={{ height: 160, background: sb.status === 'running' ? '#f0fdf4' : '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: `1px solid ${sb.status === 'running' ? '#dcfce7' : '#f1f5f9'}` }}>
                    <img src="/images/installation/sableuse-clemco.png" alt="Sableuse Clemco" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '10px 14px', opacity: sb.status === 'stopped' ? 0.4 : 1, transition: 'opacity 0.3s' }} />
                  </div>
                  <div style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.85rem', color: '#0f172a' }}>{sb.nom}</p>
                      <Badge status={sb.status} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
                        <span style={{ color: '#94a3b8' }}>Débit</span>
                        <span style={{ color: '#0f172a', fontWeight: 700 }}>{sb.debit != null ? `${sb.debit} kg/h` : '—'}</span>
                      </div>
                      {sb.todayH > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
                          <span style={{ color: '#94a3b8' }}>Aujourd'hui</span>
                          <span style={{ color: '#0f172a', fontWeight: 700 }}>{fmtH(sb.todayH)}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem' }}>
                        <span style={{ color: '#94a3b8' }}>Chaîne</span>
                        <span style={{ color: sb.chaine ? '#3FA0D6' : '#cbd5e1', fontWeight: 700 }}>{sb.chaine ?? '—'}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <button onClick={() => toggleSableuse(sb.id)} style={{ flex: 1, padding: '7px', borderRadius: 7, background: sb.status === 'running' ? '#fef2f2' : '#f0fdf4', color: sb.status === 'running' ? '#ef4444' : '#16a34a', border: `1.5px solid ${sb.status === 'running' ? '#fca5a5' : '#bbf7d0'}`, fontWeight: 800, fontSize: '0.7rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                        {sb.status === 'running' ? <><Square size={9} fill="currentColor" /> STOP</> : <><Play size={9} fill="currentColor" /> START</>}
                      </button>
                      <button onClick={() => openModal({ kind: 'anomalie', ieId: sb.ieId, nom: sb.nom })} title="Déclarer anomalie" style={{ padding: '7px 8px', background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: 7, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <AlertTriangle size={11} color="#d97706" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ══ SUPPORT ══ */}
            <SectionTitle>Support — Alimentation & Filtration</SectionTitle>
            <div style={{ display: 'flex', gap: 12, marginBottom: 18 }}>

              {/* Compresseur */}
              <div style={{ flex: 1, background: '#fff', borderRadius: 14, overflow: 'hidden', border: '1.5px solid #e2e8f0', boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <div style={{ height: 190, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9' }}>
                  <img src="/images/installation/compresseur-12-235.png" alt="Compresseur 12/235" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '10px 24px' }} />
                </div>
                <div style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div>
                      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>{compresseurNom}</p>
                      <p style={{ margin: '2px 0 0', fontSize: '0.68rem', color: '#94a3b8' }}>{nbActive} sableuse{nbActive !== 1 ? 's' : ''} active{nbActive !== 1 ? 's' : ''} · {gnrRate} L/h</p>
                    </div>
                    <Badge status={nbActive > 0 ? 'running' : 'stopped'} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem' }}>
                      <span style={{ color: '#94a3b8' }}>Durée session</span>
                      <span style={{ color: '#0f172a', fontWeight: 700 }}>{fmtH(sessionH)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem' }}>
                      <span style={{ color: '#94a3b8' }}>Autonomie estimée</span>
                      <span style={{ color: levelColor(gnrPct), fontWeight: 700 }}>≈ {gnrAutonomieH} h</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 3 }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>GNR restant</span>
                      <span style={{ color: levelColor(gnrPct), fontWeight: 800 }}>{gnrPct} % — ≈{Math.round(gnrRestL)} L</span>
                    </div>
                    <Bar pct={gnrPct} color={levelColor(gnrPct)} />
                  </div>
                  <ActionBtn onClick={() => openModal({ kind: 'plein_gnr', ieId: cmpIE?.id ?? '' })} color="#3FA0D6" icon={Fuel} label="Saisir plein GNR" />
                </div>
              </div>

              {/* Dépoussiéreur */}
              <div style={{ flex: 1, background: '#fff', borderRadius: 14, overflow: 'hidden', border: `1.5px solid ${depFillPct > 80 ? '#fca5a5' : '#e2e8f0'}`, boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }}>
                <div style={{ height: 190, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f1f5f9' }}>
                  <img src="/images/installation/depoussiereur-22kw.png" alt="Dépoussiéreur 22 KW" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: '10px 24px' }} />
                </div>
                <div style={{ padding: '12px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div>
                      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', color: '#0f172a' }}>{depNom}</p>
                      <p style={{ margin: '2px 0 0', fontSize: '0.68rem', color: '#94a3b8' }}>Donaldson · Filtration cartouche</p>
                    </div>
                    <Badge status={nbActive > 0 ? 'running' : 'stopped'} />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: 3 }}>
                      <span style={{ color: '#64748b', fontWeight: 600 }}>Seau récupération</span>
                      <span style={{ color: depFillPct > 80 ? '#ef4444' : depFillPct > 60 ? '#f59e0b' : '#16a34a', fontWeight: 800 }}>{depFillPct} %</span>
                    </div>
                    <Bar pct={depFillPct} color={depFillPct > 80 ? '#ef4444' : depFillPct > 60 ? '#f59e0b' : '#16a34a'} />
                    <p style={{ margin: '3px 0 0', fontSize: '0.66rem', color: '#94a3b8' }}>Capacité restante : ≈ {Math.max(0, Math.round(bucketKg - abrasifConsumedKg))} kg</p>
                  </div>
                  <ActionBtn onClick={() => openModal({ kind: 'anomalie', ieId: depIE?.id ?? null, nom: depNom })} color="#d97706" icon={AlertTriangle} label="Déclarer anomalie" />
                </div>
              </div>
            </div>

            {isDemo && (
              <div style={{ background: '#eff6ff', border: '1.5px dashed #93c5fd', borderRadius: 12, padding: '14px 18px', textAlign: 'center' }}>
                <p style={{ margin: '0 0 4px', fontWeight: 700, fontSize: '0.85rem', color: '#1d4ed8' }}>Affichage de démonstration</p>
                <p style={{ margin: '0 0 10px', fontSize: '0.78rem', color: '#3b82f6' }}>Niveaux, heures et consommations simulés. Créez une installation pour connecter vos vraies données et activer les actions (recharge, plein, anomalie, clôture).</p>
                <button onClick={() => navigate('/chef/installation/creer')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#3FA0D6', color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', fontSize: '0.83rem', fontWeight: 700, cursor: 'pointer' }}>
                  <Plus size={14} /> Créer une installation
                </button>
              </div>
            )}
          </div>

          <StatsPanel
            nbActive={nbActive} total={sableuses.length}
            alertesCount={alertesCount} navigate={navigate}
            isDemo={isDemo} debitTotal={debitTotal}
            gnrPct={gnrPct} sessionH={sessionH}
            onCloture={() => openModal({ kind: 'stopper_tout' })}
            anyActive={nbActive > 0}
          />
        </div>
      </div>

      {/* Modal */}
      <Modal
        modal={modal} onClose={() => setModal(null)} onSubmit={submitModal} saving={saving}
        val={modalVal} setVal={setModalVal} note={modalNote} setNote={setModalNote}
        anoType={modalAnoType} setAnoType={setModalAnoType}
        anoSev={modalAnoSev} setAnoSev={setModalAnoSev}
      />

      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: toast.ok ? '#0f172a' : '#7c3aed', color: '#fff', borderRadius: 10, padding: '10px 20px', fontSize: '0.82rem', fontWeight: 700, zIndex: 2000, boxShadow: '0 8px 30px rgba(0,0,0,0.25)', display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
          {toast.ok ? <Check size={14} /> : <AlertTriangle size={14} />}
          {toast.msg}
        </div>
      )}

      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
