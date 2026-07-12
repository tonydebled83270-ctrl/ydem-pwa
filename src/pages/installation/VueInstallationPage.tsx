import React, { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useInstallation } from '@/hooks/useInstallation'
import {
  AlertTriangle, Bell, RefreshCw, Plus, Play, Square,
  Clock, Droplets, Zap, Wifi, Loader, X, Check,
  Fuel, Droplet, LogOut, Package, Wind, ChevronRight,
} from 'lucide-react'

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
    <div style={{ height: 11, background: '#e2e8f0', borderRadius: 999, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, pct))}%`, background: color, borderRadius: 999, transition: 'width 1s ease' }} />
    </div>
  )
}

function CircleGauge({ pct, color, sub, compact = false }: { pct: number; color: string; sub: string; compact?: boolean }) {
  const size = compact ? 66 : 84
  const r    = compact ? 25 : 32
  const sw   = compact ? 9  : 11
  const cx   = size / 2, cy = size / 2
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - Math.min(100, Math.max(0, pct)) / 100)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, flexShrink: 0 }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={sw} />
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={color} strokeWidth={sw}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 1.2s ease' }}
          />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: compact ? '1rem' : '1.25rem', fontWeight: 900, color, lineHeight: 1 }}>{pct}</span>
          <span style={{ fontSize: compact ? '0.55rem' : '0.62rem', fontWeight: 800, color: '#94a3b8', lineHeight: 1.2 }}>%</span>
        </div>
      </div>
      <span style={{ fontSize: compact ? '0.58rem' : '0.65rem', color: '#64748b', fontWeight: 600, textAlign: 'center', lineHeight: 1.3 }}>{sub}</span>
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

/* ── Ligne référence équipement dans la carte sableuse ── */
function RefRow({ ieId, label, pct, color, badge, Icon, isHighlighted, onToggle, onNavigate }: {
  ieId: string; label: string; pct: number; color: string
  badge: number; Icon: React.ElementType; isHighlighted: boolean
  onToggle: (id: string) => void; onNavigate?: () => void
}) {
  return (
    <div style={{ display: 'flex', borderBottom: '1px solid #f1f5f9', borderLeft: `3px solid ${color}` }}>
      <button
        onClick={() => onToggle(ieId)}
        style={{
          flex: 1, display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 10px',
          background: isHighlighted ? `${color}18` : '#fff',
          border: 'none', cursor: badge > 1 ? 'pointer' : 'default',
          textAlign: 'left', transition: 'background 0.15s', minWidth: 0,
        }}
      >
        <Icon size={12} color={color} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, fontSize: '0.7rem', fontWeight: 700, color: '#334155', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        {badge > 1 && (
          <span style={{ fontSize: '0.58rem', fontWeight: 800, color: '#64748b', background: '#e2e8f0', borderRadius: 99, padding: '1px 7px', flexShrink: 0 }}>×{badge}</span>
        )}
        <span style={{ fontSize: '0.72rem', fontWeight: 900, color, flexShrink: 0, minWidth: 28, textAlign: 'right' }}>{pct}%</span>
      </button>
      {onNavigate && (
        <button onClick={onNavigate} style={{ padding: '0 9px', background: '#f8fafc', border: 'none', borderLeft: '1px solid #f1f5f9', cursor: 'pointer', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
          <ChevronRight size={11} color="#cbd5e1" />
        </button>
      )}
    </div>
  )
}

/* ── Panel stats droite ── */
function StatsPanel({ nbActive, total, alertesCount, navigate, isDemo, debitTotal, gnrPct, sessionH, onCloture, anyActive }: {
  nbActive: number; total: number; alertesCount: number; navigate: (p: string) => void
  isDemo: boolean; debitTotal: number; gnrPct: number; sessionH: number
  onCloture: () => void; anyActive: boolean
}) {
  const sep: React.CSSProperties = { width: 1, alignSelf: 'stretch', background: '#f1f5f9', flexShrink: 0 }
  const cell: React.CSSProperties = { padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 8 }
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', background: '#fff', border: '1.5px solid #e2e8f0', borderRadius: 12, marginBottom: 12, overflow: 'hidden', boxShadow: '0 1px 6px rgba(0,0,0,0.06)', flexWrap: 'wrap' }}>

      {/* Sableuses actives */}
      <div style={{ ...cell, gap: 10 }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: nbActive > 0 ? '#16a34a' : '#cbd5e1', boxShadow: nbActive > 0 ? '0 0 0 3px rgba(22,163,74,0.2)' : 'none', flexShrink: 0 }} />
        <div>
          <p style={{ margin: 0, fontSize: '0.57rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 700 }}>Sableuses</p>
          <p style={{ margin: 0, fontWeight: 900, fontSize: '1.1rem', color: nbActive > 0 ? '#0f172a' : '#cbd5e1', lineHeight: 1 }}>
            {nbActive}<span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 400 }}>/{total}</span>
          </p>
        </div>
      </div>

      {alertesCount > 0 && <><div style={sep} />
        <div style={{ ...cell, background: '#fef2f2' }}>
          <AlertTriangle size={14} color="#ef4444" />
          <div>
            <p style={{ margin: 0, fontSize: '0.57rem', color: '#ef4444', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 700 }}>Alertes</p>
            <p style={{ margin: 0, fontWeight: 900, fontSize: '1.1rem', color: '#ef4444', lineHeight: 1 }}>{alertesCount}</p>
          </div>
        </div>
      </>}

      <div style={sep} />
      {([
        { Icon: Droplets, label: 'Débit',    value: debitTotal > 0 ? `${debitTotal} kg/h` : '—' },
        { Icon: Clock,    label: 'Session',  value: sessionH > 0 ? fmtH(sessionH) : '—' },
        { Icon: Zap,      label: 'GNR',      value: `${gnrPct}%` },
      ] as const).map(({ Icon, label, value }, i) => (
        <React.Fragment key={label}>
          {i > 0 && <div style={sep} />}
          <div style={cell}>
            <div style={{ width: 26, height: 26, borderRadius: 7, background: '#f0f9ff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon size={12} color="#3FA0D6" />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: '0.57rem', color: '#94a3b8' }}>{label}</p>
              <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: '#0f172a' }}>{value}</p>
            </div>
          </div>
        </React.Fragment>
      ))}

      <div style={{ flex: 1 }} />

      {isDemo && <><div style={sep} />
        <div style={{ ...cell, background: '#fff7ed' }}>
          <span style={{ fontSize: '0.63rem', fontWeight: 800, color: '#c2410c', background: '#ffedd5', borderRadius: 5, padding: '2px 7px', border: '1px solid #fed7aa' }}>DÉMO</span>
          <span style={{ fontSize: '0.67rem', color: '#ea580c' }}>Données simulées</span>
        </div>
      </>}

      {!isDemo && anyActive && <><div style={sep} />
        <button onClick={onCloture} style={{ ...cell, background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '0.72rem', fontWeight: 700, gap: 5 }}>
          <LogOut size={12} /> Clôturer
        </button>
      </>}

      <div style={sep} />
      <button onClick={() => navigate('/chef/installation/creer')}
        style={{ padding: '8px 16px', background: '#3FA0D6', color: '#fff', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.75rem', fontWeight: 800, whiteSpace: 'nowrap' }}>
        <Plus size={12} /> {isDemo ? 'Créer installation' : 'Nouvelle install.'}
      </button>
    </div>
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

/* ── Diagnostic temporaire : vérifie ce qui existe en base ── */
function DiagInstallation({ worksiteId, onFound }: { worksiteId: string | null; onFound: (id: string) => void }) {
  const [lines, setLines] = useState<string[]>(['...'])
  useEffect(() => {
    const out: string[] = []
    if (!worksiteId) { setLines(['worksiteId manquant']); return }
    out.push(`Cherche chantier_id = ${worksiteId.slice(0, 12)}…`)
    setLines([...out])

    supabase.from('installations').select('id, nom, statut, chantier_id').eq('chantier_id', worksiteId)
      .then(async ({ data, error }) => {
        if (error) { out.push(`ERREUR SUPABASE: ${error.message} (${error.code})`); setLines([...out]); return }
        if (!data || data.length === 0) {
          out.push('Pas d\'installation pour ce chantier_id.')
          const { data: all } = await supabase.from('installations').select('id, nom, statut, chantier_id').eq('statut', 'actif').limit(5)
          if (!all || all.length === 0) out.push('Aucune installation "actif" en base.')
          else out.push(`Installations actives en base : ${all.map(i => `"${i.nom}"`).join(', ')}`)
          setLines([...out]); return
        }
        const actives = data.filter(i => i.statut === 'actif')
        if (actives.length > 0) {
          out.push(`TROUVE: "${actives[0].nom}" — statut=${actives[0].statut}`)
          setLines([...out])
          onFound(actives[0].id)
        } else {
          out.push(`Installation trouvée mais statut="${data[0].statut}" (besoin "actif")`)
          setLines([...out])
        }
      })
  }, [worksiteId])
  return (
    <div style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 6, padding: '8px 10px' }}>
      {lines.map((l, i) => (
        <p key={i} style={{ margin: i === 0 ? 0 : '2px 0 0', fontSize: '0.68rem', color: l.startsWith('TROUVE') ? '#86efac' : l.startsWith('ERREUR') ? '#fca5a5' : '#bfdbfe', fontFamily: 'monospace' }}>{l}</p>
      ))}
    </div>
  )
}

/* ══════════════════════════ PAGE PRINCIPALE ══════════════════════════ */
export default function VueInstallationPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [searchParams] = useSearchParams()

  /* wsid et inst dans l'URL = priorité absolue (viennent de la création) */
  const urlWsId  = searchParams.get('wsid')
  const urlInstId = searchParams.get('inst')

  const [worksiteId, setWorksiteId] = useState<string | null>(urlWsId ?? localStorage.getItem('ydem_active_worksite'))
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
  const [demoOverride, setDemoOverride] = useState<boolean | null>(null)
  const [highlightedIeId, setHighlightedIeId] = useState<string | null>(null)

  function toggleHighlight(id: string) {
    setHighlightedIeId(prev => prev === id ? null : id)
  }

  function showToast(msg: string, ok = true) {
    setToast({ msg, ok })
    setTimeout(() => setToast(null), 3000)
  }

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 10_000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    async function resolveWorksite() {
      /* Priorité 1 : URL param (vient de la création) */
      /* Priorité 2 : localStorage */
      /* Priorité 3 : profil Supabase */
      /* Priorité 4 : chercher n'importe quelle installation active */
      let wsId = urlWsId ?? localStorage.getItem('ydem_active_worksite')

      if (!wsId && user?.id) {
        const { data: profile } = await supabase
          .from('users').select('current_worksite_id').eq('id', user.id).maybeSingle()
        wsId = profile?.current_worksite_id ?? null
      }

      if (!wsId) {
        const { data: inst } = await supabase
          .from('installations').select('chantier_id').eq('statut', 'actif')
          .order('created_at', { ascending: false }).limit(1).maybeSingle()
        wsId = inst?.chantier_id ?? null
      }

      if (wsId) {
        if (wsId !== worksiteId) setWorksiteId(wsId)
        localStorage.setItem('ydem_active_worksite', wsId)
        const { data: ws } = await supabase.from('worksites').select('name').eq('id', wsId).maybeSingle()
        if (ws?.name) setSiteName(ws.name)
      }
    }

    resolveWorksite()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, urlWsId])

  const inst = useInstallation(worksiteId, urlInstId)
  const autoDemo = !inst.installation && !inst.loading
  const isDemo = demoOverride !== null ? demoOverride : autoDemo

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
  const cmpIE = inst.compresseurs[0]
  const depIE = inst.depoussiéreurs[0]

  type SableuseRow = {
    id: string; ieId: string; nom: string; status: SbStatus
    debit: number|null; chaine: string|null; todayH: number
    tremieId: string | null
    cmpIeId: string | null
    depIeId: string | null
  }

  const sableuses: SableuseRow[] = isDemo
    ? DEMO_SABLEUSES.map((d, i) => ({
        id: d.id, ieId: d.id,
        nom: d.nom,
        status: demoStatus[d.id] ? 'running' : 'stopped',
        debit: demoStatus[d.id] ? d.debit : null,
        chaine: demoStatus[d.id] ? `Chaîne ${i + 1}` : null,
        todayH: demoStatus[d.id] && demoStartTimes[d.id] ? (Date.now() - demoStartTimes[d.id]) / 3_600_000 : 0,
        tremieId: i < 2 ? 't1' : 't2',
        cmpIeId: 'demo-cmp',
        depIeId: 'demo-dep',
      }))
    : inst.sableuses.map((ie, i) => ({
        id: ie.id, ieId: ie.id,
        nom: ie.equipements?.nom ?? `Sableuse ${i + 1}`,
        status: inst.isActive(ie.id) ? 'running' : 'stopped',
        debit: inst.isActive(ie.id) ? (ie.equipements?.debit_abrasif_kg_h ?? null) : null,
        chaine: `Chaîne ${String.fromCharCode(65 + i)}`,
        todayH: inst.sableuseDureeTodayH(ie.id),
        tremieId: ie.tremie_ie_id,
        cmpIeId: ie.compresseur_ie_id,
        depIeId: ie.depoussiéreur_ie_id,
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
  const bucketKg = depIE?.equipements?.volume_seau ?? 150
  const abrasifConsumedKg = isDemo
    ? DEMO_SABLEUSES.reduce((s, d) => demoStartTimes[d.id] && demoStatus[d.id] && d.debit ? s + (Date.now() - demoStartTimes[d.id]) / 3_600_000 * d.debit : s, 0)
    : Math.max(0, inst.abrasifDispo - inst.abrasifKgRestant)
  const depFillPct = Math.min(100, Math.round((abrasifConsumedKg / bucketKg) * 100))
  const depNom = depIE?.equipements?.nom ?? 'Dépoussiéreur 22 KW'

  const debitTotal = sableuses.filter(s => s.status === 'running').reduce((s, sb) => s + (sb.debit ?? 180), 0)

  const sharingCounts = new Map<string, number>()
  for (const sb of sableuses) {
    for (const ieId of [sb.tremieId, sb.cmpIeId, sb.depIeId]) {
      if (ieId) sharingCounts.set(ieId, (sharingCounts.get(ieId) ?? 0) + 1)
    }
  }
  const tremieMap = Object.fromEntries(tremies.map(t => [t.id, t]))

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
    <div style={{ minHeight: '60vh', background: '#f0f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>Chargement…</p>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  return (
    <div style={{ background: '#f0f5f9', fontFamily: 'system-ui,-apple-system,sans-serif', margin: '-1rem', minHeight: 'calc(100% + 2rem)' }}>

      <div style={{ display: 'flex', flexDirection: 'column' }}>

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
          {/* Bouton démo / réel — visible tant qu'on n'a pas supprimé le diagnostic */}
          {(inst.installation || autoDemo) && (
            <button
              onClick={() => setDemoOverride(prev => prev === null ? !autoDemo : !prev)}
              title={isDemo ? 'Passer en données réelles' : 'Passer en démo'}
              style={{
                display: 'flex', alignItems: 'center', gap: 5,
                background: isDemo ? '#fff7ed' : '#f0fdf4',
                border: `1.5px solid ${isDemo ? '#fed7aa' : '#bbf7d0'}`,
                color: isDemo ? '#c2410c' : '#15803d',
                borderRadius: 8, padding: '5px 10px',
                fontSize: '0.68rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap',
              }}
            >
              {isDemo ? '🟠 DÉMO' : '🟢 RÉEL'}
            </button>
          )}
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

        {/* ══ BANNIÈRE DÉMO — bien visible ══ */}
        {isDemo && (
          <div style={{ background: 'linear-gradient(135deg, #1e40af 0%, #3FA0D6 100%)', padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{ flex: 1 }}>
                <p style={{ margin: '0 0 4px', fontWeight: 900, fontSize: '1rem', color: '#fff' }}>Aucune installation active</p>
                <p style={{ margin: 0, fontSize: '0.78rem', color: '#bfdbfe' }}>Chantier cherché : <strong style={{ color: '#fff' }}>{worksiteId ?? 'non défini'}</strong></p>
              </div>
              <button onClick={() => navigate('/chef/installation/creer')}
                style={{ flexShrink: 0, background: '#fff', color: '#1e40af', border: 'none', borderRadius: 10, padding: '12px 20px', fontWeight: 900, fontSize: '0.9rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 7, boxShadow: '0 4px 14px rgba(0,0,0,0.2)', whiteSpace: 'nowrap' }}>
                <Plus size={16} /> Créer l'installation
              </button>
            </div>
            {/* Diagnostic direct */}
            <DiagInstallation worksiteId={worksiteId} onFound={id => { void id; inst.refresh() }} />
          </div>
        )}

        <div style={{ padding: '14px 16px 36px' }}>

            <StatsPanel
              nbActive={nbActive} total={sableuses.length}
              alertesCount={alertesCount} navigate={navigate}
              isDemo={isDemo} debitTotal={debitTotal}
              gnrPct={gnrPct} sessionH={sessionH}
              onCloture={() => openModal({ kind: 'stopper_tout' })}
              anyActive={nbActive > 0}
            />

            {/* ══ SCHÉMA INSTALLATION ══ */}
            {(() => {
              /* Maps IE id → équipement pour lookup par sableuse */
              const cmpMap = Object.fromEntries(inst.compresseurs.map(ie => [ie.id, ie]))
              const depMap = Object.fromEntries(inst.depoussiéreurs.map(ie => [ie.id, ie]))

              return (
                <>
                  {/* ══ 1. CONTENEUR PLEINE LARGEUR ══ */}
                  <div style={{ background: '#fff', borderRadius: 16, border: '1.5px solid #e2e8f0', boxShadow: '0 2px 16px rgba(0,0,0,0.07)', overflow: 'hidden', display: 'flex', alignItems: 'stretch', marginBottom: 10 }}>
                    <div style={{ flex: 1, padding: '20px 28px', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <img src="/images/installation/conteneur-tremies.png" alt="Conteneur de sablage"
                        style={{ width: '100%', maxHeight: 220, objectFit: 'contain' }} />
                    </div>
                    <div style={{ width: 200, flexShrink: 0, borderLeft: '1px solid #f1f5f9', padding: '18px 16px', display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Badge status={nbActive > 0 ? 'running' : 'stopped'} />
                        <p style={{ margin: 0, fontWeight: 900, fontSize: '0.88rem', color: '#0f172a' }}>Conteneur 10 pieds</p>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.72rem', color: '#64748b', lineHeight: 1.4 }}>
                        <span style={{ fontWeight: 900, fontSize: '1.4rem', color: nbActive > 0 ? '#16a34a' : '#94a3b8', lineHeight: 1 }}>{nbActive}</span>
                        <span style={{ marginLeft: 4 }}>/{sableuses.length} en marche</span>
                      </p>
                      {alerts.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {alerts.map(a => (
                            <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 5, background: a.level === 'danger' ? '#fef2f2' : '#fffbeb', border: `1px solid ${a.level === 'danger' ? '#fca5a5' : '#fde68a'}`, borderRadius: 7, padding: '6px 9px' }}>
                              <AlertTriangle size={11} color={a.level === 'danger' ? '#ef4444' : '#d97706'} />
                              <span style={{ fontSize: '0.65rem', fontWeight: 600, color: a.level === 'danger' ? '#dc2626' : '#b45309' }}>{a.msg}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ══ 2. SABLEUSES — lignes horizontales ══ */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {sableuses.map(sb => {
                      const isRunning = sb.status === 'running'

                      const sbCmp    = isDemo ? cmpIE : (sb.cmpIeId ? cmpMap[sb.cmpIeId] : null)
                      const sbGnrPct = isDemo ? gnrPct : sbCmp ? Math.min(100, Math.round((inst.gnrLitresRestant(sbCmp.id) / (sbCmp.niveau_gnr_depart || 300)) * 100)) : 0
                      const sbGnrC   = levelColor(sbGnrPct)
                      const sbCmpNom = sbCmp?.equipements?.nom ?? 'Compresseur'
                      const cmpImg   = (() => {
                        const n = sbCmpNom.toLowerCase()
                        if (n.includes('compair'))                        return '/images/installation/compresseur-compair.png'
                        if (n.includes('10/105') || n.includes('10-105')) return '/images/installation/compresseur-10-105.png'
                        return '/images/installation/compresseur-12-235.png'
                      })()

                      const sbDep    = isDemo ? depIE : (sb.depIeId ? depMap[sb.depIeId] : null)
                      const sbDepPct = isDemo ? depFillPct : sbDep ? Math.min(100, Math.round((abrasifConsumedKg / (sbDep.equipements?.volume_seau ?? 150)) * 100)) : 0
                      const sbDepC   = sbDepPct < 60 ? '#16a34a' : sbDepPct < 80 ? '#d97706' : '#dc2626'
                      const sbDepNom = sbDep?.equipements?.nom ?? 'Dépoussiéreur'

                      const sbTremie    = sb.tremieId ? (tremieMap[sb.tremieId] ?? null) : null
                      const sbTremiePct = sbTremie?.pct ?? 0
                      const sbTremieC   = sbTremiePct > 40 ? '#16a34a' : sbTremiePct > 20 ? '#d97706' : '#dc2626'
                      const sbTremieNom = sbTremie?.nom ?? 'Trémie'

                      const tremieBadge = sb.tremieId ? (sharingCounts.get(sb.tremieId) ?? 1) : 0
                      const cmpBadge    = sb.cmpIeId  ? (sharingCounts.get(sb.cmpIeId)  ?? 1) : 0
                      const depBadge    = sb.depIeId  ? (sharingCounts.get(sb.depIeId)  ?? 1) : 0

                      const hasHighlight = !!highlightedIeId && (
                        sb.tremieId === highlightedIeId ||
                        sb.cmpIeId  === highlightedIeId ||
                        sb.depIeId  === highlightedIeId
                      )
                      const dimmed = !!highlightedIeId && !hasHighlight

                      const jauges = [
                        { key: 'abrasif', label: 'Abrasif', img: '/images/installation/tremie-inox.png',       pct: sbTremiePct, color: sbTremieC, badge: tremieBadge, ieId: sb.tremieId, actionKind: 'recharge' as const, nom: sbTremieNom },
                        { key: 'gnr',     label: 'GNR',     img: cmpImg,                                       pct: sbGnrPct,    color: sbGnrC,    badge: cmpBadge,    ieId: sb.cmpIeId,  actionKind: 'plein_gnr' as const, nom: sbCmpNom  },
                        { key: 'seau',    label: 'Seau',    img: '/images/installation/depoussiereur-22kw.png', pct: sbDepPct,    color: sbDepC,    badge: depBadge,    ieId: sb.depIeId,  actionKind: null,                 nom: sbDepNom  },
                      ]

                      // SVG circular gauge helper
                      const ArcGauge = ({ pct, color }: { pct: number; color: string }) => {
                        const r = 26
                        const circ = 2 * Math.PI * r
                        const trackLen = circ * 0.75
                        const fillLen = Math.min((pct / 100) * trackLen, trackLen)
                        return (
                          <svg width="64" height="56" viewBox="-32 -32 64 56" style={{ overflow: 'visible', flexShrink: 0 }}>
                            <g transform="rotate(135)">
                              <circle cx="0" cy="0" r={r} fill="none" stroke="#e2e8f0" strokeWidth="7"
                                strokeDasharray={`${trackLen} ${circ - trackLen}`} strokeLinecap="round" />
                              {fillLen > 0.5 && (
                                <circle cx="0" cy="0" r={r} fill="none" stroke={color} strokeWidth="7"
                                  strokeDasharray={`${fillLen} ${circ - fillLen}`} strokeLinecap="round"
                                  style={{ transition: 'stroke-dasharray 0.8s ease' }} />
                              )}
                            </g>
                            <text x="0" y="1" textAnchor="middle" dominantBaseline="middle"
                              style={{ fontSize: 13, fontWeight: 900, fill: color }}>{pct}%</text>
                          </svg>
                        )
                      }

                      return (
                        <div key={sb.id} style={{
                          background: '#fff',
                          borderRadius: 16,
                          border: `1.5px solid ${hasHighlight ? '#3FA0D6' : isRunning ? '#86efac' : '#e2e8f0'}`,
                          boxShadow: hasHighlight
                            ? '0 0 0 3px rgba(63,160,214,0.2), 0 4px 20px rgba(63,160,214,0.14)'
                            : isRunning ? '0 4px 20px rgba(22,163,74,0.12)' : '0 2px 10px rgba(0,0,0,0.06)',
                          display: 'flex', alignItems: 'stretch',
                          overflow: 'hidden',
                          opacity: dimmed ? 0.28 : 1,
                          transition: 'opacity 0.2s, box-shadow 0.2s, border-color 0.2s',
                        }}>

                          {/* ── Identité sableuse ── */}
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '16px 14px', background: isRunning ? 'linear-gradient(160deg,#f0fdf4,#dcfce7)' : '#f8fafc', width: 130, borderRight: '1px solid #f1f5f9', flexShrink: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: isRunning ? '#dcfce7' : '#f1f5f9', borderRadius: 99, padding: '4px 10px' }}>
                              <div style={{ position: 'relative' }}>
                                <div style={{ width: 7, height: 7, borderRadius: '50%', background: isRunning ? '#16a34a' : '#94a3b8' }} />
                                {isRunning && <div style={{ position: 'absolute', inset: -2, borderRadius: '50%', border: '1.5px solid #86efac', animation: 'sbpulse 1.8s ease-in-out infinite' }} />}
                              </div>
                              <span style={{ fontSize: '0.58rem', fontWeight: 800, color: isRunning ? '#16a34a' : '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                {isRunning ? 'En marche' : 'Arrêtée'}
                              </span>
                            </div>
                            <img src="/images/installation/sableuse-clemco.png" alt=""
                              style={{ height: 62, objectFit: 'contain', opacity: isRunning ? 1 : 0.13, filter: isRunning ? 'drop-shadow(0 4px 12px rgba(22,163,74,0.3))' : 'none' }} />
                            <p style={{ margin: 0, fontWeight: 900, fontSize: '0.82rem', color: '#0f172a', textAlign: 'center', lineHeight: 1.2 }}>{sb.nom}</p>
                            {isRunning && (sb.debit || sb.todayH > 0.017) && (
                              <p style={{ margin: 0, fontSize: '0.6rem', fontWeight: 700, color: '#16a34a', textAlign: 'center', lineHeight: 1.5 }}>
                                {[sb.debit ? `${sb.debit} kg/h` : null, sb.todayH > 0.017 ? fmtH(sb.todayH) : null].filter(Boolean).join(' · ')}
                              </p>
                            )}
                          </div>

                          {/* ── 3 colonnes équipements ── */}
                          <div style={{ flex: 1, display: 'flex' }}>
                            {jauges.map(({ key, label, img, pct, color, badge, ieId, actionKind, nom }) => {
                              const isHL = !!ieId && highlightedIeId === ieId
                              return (
                                <div key={key} onClick={() => ieId && toggleHighlight(ieId)}
                                  style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '14px 8px 12px', borderLeft: '1px solid #f1f5f9', background: isHL ? `${color}09` : 'transparent', cursor: 'pointer', transition: 'background 0.15s' }}>
                                  <img src={img} alt="" style={{ height: 72, objectFit: 'contain', filter: 'drop-shadow(0 4px 14px rgba(0,0,0,0.22))' }} />
                                  <ArcGauge pct={pct} color={color} />
                                  <div style={{ textAlign: 'center' }}>
                                    <p style={{ margin: 0, fontSize: '0.6rem', fontWeight: 900, color, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                                      {label}{badge > 1 ? <span style={{ marginLeft: 3, fontWeight: 700, opacity: 0.7 }}>×{badge}</span> : null}
                                    </p>
                                  </div>
                                  {!isDemo && actionKind && ieId && !ieId.startsWith('demo') ? (
                                    <button onClick={e => { e.stopPropagation(); openModal({ kind: actionKind, ieId: ieId!, nom }) }}
                                      style={{ padding: '5px 12px', borderRadius: 8, background: actionKind === 'recharge' ? '#f0fdf4' : '#f0f9ff', border: `1.5px solid ${actionKind === 'recharge' ? '#86efac' : '#bae6fd'}`, color: actionKind === 'recharge' ? '#16a34a' : '#0369a1', fontSize: '0.6rem', fontWeight: 800, cursor: 'pointer', whiteSpace: 'nowrap' }}>
                                      + {actionKind === 'recharge' ? 'Abrasif' : 'GNR'}
                                    </button>
                                  ) : <div style={{ height: 28 }} />}
                                </div>
                              )
                            })}
                          </div>

                        </div>
                      )
                    })}
                  </div>

                  {/* ══ 4. ÉQUIPEMENTS DE L'INSTALLATION ══ */}
                  {!isDemo && [...inst.compresseurs, ...inst.tremies, ...inst.depoussiéreurs].length > 0 && (
                    <div style={{ marginTop: 16 }}>
                      <p style={{ margin: '0 0 8px', fontSize: '0.6rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Équipements</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {[...inst.compresseurs, ...inst.tremies, ...inst.depoussiéreurs].map(ie => {
                          const etat    = inst.etatIE(ie)
                          const etatPct = etat.valeur
                          const etatC   = etat.niveau === 'danger' ? '#dc2626' : etat.niveau === 'warning' ? '#d97706' : '#16a34a'
                          const ieNom   = ie.equipements?.nom ?? 'Équipement'
                          const ieType  = ie.equipements?.type
                          const badge   = inst.sharingMap.get(ie.id)?.length ?? 0
                          const eqUrl   = `/chef/installation/equipement/${ie.id}?wsid=${worksiteId ?? ''}&inst=${urlInstId ?? ''}`
                          const eqPhoto = (() => {
                            const n = ieNom.toLowerCase()
                            if (ieType === 'compresseur') {
                              if (n.includes('compair'))                        return '/images/installation/compresseur-compair.png'
                              if (n.includes('10/105') || n.includes('10-105')) return '/images/installation/compresseur-10-105.png'
                              return '/images/installation/compresseur-12-235.png'
                            }
                            if (ieType === 'tremie')        return '/images/installation/tremie-inox.png'
                            if (ieType === 'depoussiéreur') return '/images/installation/depoussiereur-22kw.png'
                            return '/images/installation/compresseur-12-235.png'
                          })()
                          return (
                            <button key={ie.id} onClick={() => navigate(eqUrl)}
                              style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: `1.5px solid ${etatC}30`, borderLeft: `4px solid ${etatC}`, borderRadius: 12, padding: '10px 14px', cursor: 'pointer', textAlign: 'left', width: '100%', boxShadow: '0 1px 6px rgba(0,0,0,0.05)' }}>
                              <img src={eqPhoto} alt="" style={{ height: 44, width: 44, objectFit: 'contain', flexShrink: 0, filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.12))' }} />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 5 }}>
                                  <p style={{ margin: 0, fontWeight: 800, fontSize: '0.8rem', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{ieNom}</p>
                                  {badge > 0 && <span style={{ fontSize: '0.58rem', fontWeight: 800, color: '#64748b', background: '#f1f5f9', borderRadius: 99, padding: '1px 7px', flexShrink: 0 }}>×{badge}</span>}
                                </div>
                                <div style={{ height: 5, background: '#e2e8f0', borderRadius: 99, overflow: 'hidden' }}>
                                  <div style={{ height: '100%', width: `${Math.min(100, etatPct)}%`, background: etatC, borderRadius: 99, transition: 'width 0.6s' }} />
                                </div>
                                <p style={{ margin: '3px 0 0', fontSize: '0.62rem', fontWeight: 700, color: etatC }}>
                                  {etatPct}%{etat.niveau !== 'ok' ? ` — ${etat.niveau === 'danger' ? 'ALERTE' : 'ATTENTION'}` : ''}
                                </p>
                              </div>
                              <ChevronRight size={14} color="#cbd5e1" style={{ flexShrink: 0 }} />
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </>
              )
            })()}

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

      <style>{`
        @keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
        @keyframes sbpulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.4;transform:scale(1.5)}}
        @media(max-width:767px){
          .install-aside{ display:none !important; }
          .install-main-row{ flex-direction:column; }
          .install-sableuses-grid{ grid-template-columns:repeat(2,1fr) !important; }
          .install-tremies-row{ flex-wrap:wrap; }
          .install-tremies-row > *{ width:100% !important; flex-shrink:unset !important; min-width:0; }
          .install-support-row{ flex-direction:column; }
        }
      `}</style>
    </div>
  )
}
