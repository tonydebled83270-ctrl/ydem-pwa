import { useState, useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import type { Request, Blocage, BlocageType } from '@/types'
import { BLOCAGE_LABELS } from '@/types'
import {
  Info, AlertTriangle, ShieldAlert, CheckCircle, Loader,
  Package, Wrench, Unlock, Clock, Camera, X, ChevronDown, ChevronUp,
} from 'lucide-react'

type Filtre = 'attente' | 'traite' | 'tous'

interface RequestEnrichi extends Request {
  user_name?: string
  worksite_name?: string
}

interface BlocageEnrichi extends Blocage {
  reporter_name?: string
  resolver_name?: string
}

interface ResolutionPanel {
  id: string
  note: string
  photoFile: File | null
  photoPreview: string | null
  saving: boolean
  erreur: string | null
}

const KIND_LABELS: Record<string, string> = {
  info:     'Information',
  materiel: 'Besoin matériel',
  panne:    'Panne / problème',
  securite: 'Urgence sécurité',
}

const KIND_ICONS: Record<string, React.ReactNode> = {
  info:     <Info size={20} />,
  materiel: <Package size={20} />,
  panne:    <Wrench size={20} />,
  securite: <ShieldAlert size={20} />,
}

const LEVEL_CFG: Record<number, { label: string; bg: string; color: string; border: string }> = {
  1: { label: 'Info / Besoin',    bg: '#e8f4fc', color: '#1e7aad', border: '#3FA0D6' },
  2: { label: 'Blocage (ancien)', bg: '#fff7ed', color: '#ea580c', border: '#fb923c' },
  3: { label: 'URGENCE SÉCURITÉ', bg: '#fee2e2', color: '#dc2626', border: '#dc2626' },
}

function formatDuree(startedAt: string, endedAt?: string | null): string {
  const end = endedAt ? new Date(endedAt).getTime() : Date.now()
  const ms = end - new Date(startedAt).getTime()
  const h  = Math.floor(ms / 3600000)
  const m  = Math.floor((ms % 3600000) / 60000)
  if (h === 0) return `${m} min`
  return `${h}h${m.toString().padStart(2, '0')}`
}

export default function SignalementsPage() {
  const { user }    = useAuth()
  const { worksite } = useWorksite()

  const [requests,       setRequests]       = useState<RequestEnrichi[]>([])
  const [blocagesActifs, setBlocagesActifs] = useState<BlocageEnrichi[]>([])
  const [blocagesResolus,setBlocagesResolus]= useState<BlocageEnrichi[]>([])
  const [loading,        setLoading]        = useState(true)
  const [filtre,         setFiltre]         = useState<Filtre>('attente')
  const [handling,       setHandling]       = useState<string | null>(null)
  const [resolution,     setResolution]     = useState<ResolutionPanel | null>(null)
  const [showResolus,    setShowResolus]    = useState(false)
  const [, setTick] = useState(0)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const loadRef = useRef<() => void>(() => {})

  // mise à jour du chrono toutes les minutes
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 60000)
    return () => clearInterval(id)
  }, [])

  async function load() {
    setLoading(true)
    if (!worksite) { setRequests([]); setLoading(false); return }

    const { data: reqs } = await supabase
      .from('requests')
      .select('*')
      .eq('worksite_id', worksite.id)
      .order('at', { ascending: false })
      .limit(100)

    if (reqs && reqs.length > 0) {
      const userIds = [...new Set(reqs.map((r: Request) => r.user_id))]
      const wsIds   = [...new Set(reqs.map((r: Request) => r.worksite_id))]
      const [{ data: users }, { data: ws }] = await Promise.all([
        supabase.from('users').select('id, name').in('id', userIds),
        supabase.from('worksites').select('id, name').in('id', wsIds),
      ])
      const uMap = Object.fromEntries((users ?? []).map((u: { id: string; name: string }) => [u.id, u.name]))
      const wMap = Object.fromEntries((ws ?? []).map((w: { id: string; name: string }) => [w.id, w.name]))
      setRequests(reqs.map((r: Request) => ({ ...r, user_name: uMap[r.user_id], worksite_name: wMap[r.worksite_id] })) as RequestEnrichi[])
    } else {
      setRequests([])
    }

    // Blocages actifs
    const { data: actifs } = await supabase
      .from('blocages')
      .select('*')
      .eq('worksite_id', worksite.id)
      .is('resolved_at', null)
      .order('started_at', { ascending: false })
      .limit(50)

    // Blocages résolus (5 derniers)
    const { data: resolus } = await supabase
      .from('blocages')
      .select('*')
      .eq('worksite_id', worksite.id)
      .not('resolved_at', 'is', null)
      .order('resolved_at', { ascending: false })
      .limit(5)

    async function enrichirBlocages(blocs: Blocage[]): Promise<BlocageEnrichi[]> {
      if (!blocs.length) return []
      const ids = [...new Set([
        ...blocs.filter(b => b.reported_by).map(b => b.reported_by as string),
        ...blocs.filter(b => b.resolved_by).map(b => b.resolved_by as string),
      ])]
      if (!ids.length) return blocs.map(b => ({ ...b }))
      const { data: users } = await supabase.from('users').select('id, name').in('id', ids)
      const uMap = Object.fromEntries((users ?? []).map((u: { id: string; name: string }) => [u.id, u.name]))
      return blocs.map(b => ({
        ...b,
        reporter_name: b.reported_by ? uMap[b.reported_by] : undefined,
        resolver_name: b.resolved_by ? uMap[b.resolved_by] : undefined,
      }))
    }

    setBlocagesActifs(await enrichirBlocages((actifs ?? []) as Blocage[]))
    setBlocagesResolus(await enrichirBlocages((resolus ?? []) as Blocage[]))
    setLoading(false)
  }

  useEffect(() => { loadRef.current = load })

  useEffect(() => { load() }, [worksite?.id])

  /* Rafraîchit quand le chef revient sur la page — ref pour éviter closure périmée */
  useEffect(() => {
    function onVisible() { if (document.visibilityState === 'visible') loadRef.current() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  async function marquerTraite(id: string) {
    setHandling(id)
    await supabase.from('requests').update({ handled: true }).eq('id', id)
    setRequests(prev => prev.map(r => r.id === id ? { ...r, handled: true } : r))
    setHandling(null)
  }

  function ouvrirResolution(id: string) {
    setResolution({ id, note: '', photoFile: null, photoPreview: null, saving: false, erreur: null })
  }

  function choisirPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !resolution) return
    const preview = URL.createObjectURL(file)
    setResolution(prev => prev ? { ...prev, photoFile: file, photoPreview: preview } : prev)
  }

  async function confirmerResolution() {
    if (!user || !worksite || !resolution) return
    if (!resolution.note.trim()) {
      setResolution(prev => prev ? { ...prev, erreur: 'La note de résolution est obligatoire.' } : prev)
      return
    }
    setResolution(prev => prev ? { ...prev, saving: true, erreur: null } : prev)

    let photoUrl: string | null = null
    if (resolution.photoFile) {
      const ext  = resolution.photoFile.name.split('.').pop() ?? 'jpg'
      const path = `blocages/${worksite.id}/${resolution.id}_reso_${Date.now()}.${ext}`
      const { data: up } = await supabase.storage.from('photos').upload(path, resolution.photoFile, { upsert: true })
      if (up) {
        const { data: pub } = supabase.storage.from('photos').getPublicUrl(path)
        photoUrl = pub.publicUrl
      }
    }

    await supabase.from('blocages').update({
      resolved_at:          new Date().toISOString(),
      resolved_by:          user.id,
      resolution_note:      resolution.note.trim(),
      resolution_photo_url: photoUrl,
    }).eq('id', resolution.id)

    setBlocagesActifs(prev => prev.filter(b => b.id !== resolution.id))
    setResolution(null)
    // recharge les résolus pour inclure le nouveau
    const { data: resolus } = await supabase
      .from('blocages')
      .select('*')
      .eq('worksite_id', worksite.id)
      .not('resolved_at', 'is', null)
      .order('resolved_at', { ascending: false })
      .limit(5)
    if (resolus) {
      const ids = [...new Set([
        ...(resolus as Blocage[]).filter(b => b.reported_by).map(b => b.reported_by as string),
        ...(resolus as Blocage[]).filter(b => b.resolved_by).map(b => b.resolved_by as string),
      ])]
      let uMap: Record<string, string> = {}
      if (ids.length) {
        const { data: users } = await supabase.from('users').select('id, name').in('id', ids)
        uMap = Object.fromEntries((users ?? []).map((u: { id: string; name: string }) => [u.id, u.name]))
      }
      setBlocagesResolus((resolus as Blocage[]).map(b => ({
        ...b,
        reporter_name: b.reported_by ? uMap[b.reported_by] : undefined,
        resolver_name: b.resolved_by ? uMap[b.resolved_by] : undefined,
      })))
    }
  }

  const filtrées  = requests.filter(r =>
    filtre === 'tous'    ? true :
    filtre === 'attente' ? !r.handled :
    r.handled
  )
  const nbAttente = requests.filter(r => !r.handled).length
  const nbTraites = requests.filter(r => r.handled).length

  return (
    <div>
      <h1 style={{ fontSize: '1.3rem', fontWeight: 700, marginBottom: '1rem' }}>Signalements</h1>

      {/* ── Blocages actifs ── */}
      {!loading && blocagesActifs.length > 0 && (
        <div style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: '0.78rem', fontWeight: 700, color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertTriangle size={14} /> Blocage actif ({blocagesActifs.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {blocagesActifs.map(b => (
              <div key={b.id} className="card" style={{ border: '2px solid #dc2626', background: '#fff5f5' }}>
                {/* En-tête */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <span style={{ fontWeight: 800, color: '#dc2626', fontSize: '0.95rem', flex: 1, marginRight: '0.5rem' }}>
                    {BLOCAGE_LABELS[b.type as BlocageType] ?? b.type}
                  </span>
                  {/* Chrono temps réel */}
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', background: '#dc2626', color: '#fff', borderRadius: '999px', padding: '0.2rem 0.65rem', fontSize: '0.78rem', fontWeight: 700, flexShrink: 0 }}>
                    <Clock size={12} />
                    {formatDuree(b.started_at)}
                  </span>
                </div>

                {b.description && (
                  <p style={{ margin: '0 0 0.6rem', fontSize: '0.88rem', color: '#7f1d1d', lineHeight: 1.45, background: '#fee2e2', borderRadius: '0.45rem', padding: '0.5rem 0.7rem' }}>
                    {b.description}
                  </p>
                )}

                {/* Photo du blocage */}
                {b.photo_url && (
                  <a href={b.photo_url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginBottom: '0.6rem' }}>
                    <img src={b.photo_url} alt="Photo blocage"
                      style={{ width: '100%', maxHeight: '160px', objectFit: 'cover', borderRadius: '0.55rem', border: '1px solid #fca5a5' }} />
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.72rem', color: '#dc2626' }}>Photo du blocage — appuie pour agrandir</p>
                  </a>
                )}

                <p style={{ margin: '0 0 0.75rem', fontSize: '0.78rem', color: '#dc2626' }}>
                  Signalé par <strong>{b.reporter_name ?? '—'}</strong>
                  {' · '}
                  {new Date(b.started_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  {' à '}
                  {new Date(b.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </p>

                {/* Formulaire de résolution */}
                {resolution?.id === b.id ? (
                  <div style={{ background: '#f0fdf4', border: '1.5px solid #86efac', borderRadius: '0.85rem', padding: '1rem' }}>
                    <p style={{ margin: '0 0 0.75rem', fontSize: '0.92rem', fontWeight: 700, color: '#14532d' }}>
                      Lever le blocage
                    </p>

                    {/* Note obligatoire */}
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: '#15803d', marginBottom: '0.3rem' }}>
                      Note de résolution <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      value={resolution.note}
                      onChange={e => setResolution(prev => prev ? { ...prev, note: e.target.value, erreur: null } : prev)}
                      rows={3}
                      placeholder="Qu'est-ce qui a permis de lever le blocage ?"
                      style={{
                        width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.75rem',
                        borderRadius: '0.55rem', border: '1.5px solid',
                        borderColor: resolution.erreur ? '#dc2626' : '#86efac',
                        fontSize: '0.9rem', resize: 'vertical', marginBottom: '0.5rem',
                        background: '#fff', color: '#1a2332', outline: 'none',
                        fontFamily: 'inherit',
                      }}
                    />
                    {resolution.erreur && (
                      <p style={{ margin: '0 0 0.5rem', fontSize: '0.82rem', color: '#dc2626', fontWeight: 600 }}>
                        {resolution.erreur}
                      </p>
                    )}

                    {/* Photo optionnelle */}
                    <p style={{ margin: '0 0 0.4rem', fontSize: '0.82rem', fontWeight: 700, color: '#15803d' }}>
                      Photo de résolution <span style={{ fontWeight: 400, color: '#6b7f8f' }}>(conseillée)</span>
                    </p>
                    {resolution.photoPreview ? (
                      <div style={{ position: 'relative', marginBottom: '0.65rem' }}>
                        <img src={resolution.photoPreview} alt="Aperçu"
                          style={{ width: '100%', maxHeight: '140px', objectFit: 'cover', borderRadius: '0.55rem', border: '2px solid #86efac' }} />
                        <button
                          onClick={() => setResolution(prev => prev ? { ...prev, photoFile: null, photoPreview: null } : prev)}
                          style={{ position: 'absolute', top: '0.4rem', right: '0.4rem', background: '#dc2626', border: 'none', borderRadius: '999px', padding: '0.25rem', cursor: 'pointer', lineHeight: 0 }}>
                          <X size={14} color="#fff" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => photoInputRef.current?.click()}
                        style={{ width: '100%', padding: '0.65rem', borderRadius: '0.55rem', background: '#fff', border: '1.5px dashed #86efac', fontSize: '0.88rem', color: '#15803d', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
                        <Camera size={16} /> Ajouter une photo
                      </button>
                    )}
                    <input ref={photoInputRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }} onChange={choisirPhoto} />

                    {/* Boutons */}
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        onClick={() => setResolution(null)}
                        disabled={resolution.saving}
                        style={{ flex: 1, padding: '0.7rem', borderRadius: '0.55rem', background: 'var(--color-fond)', border: '1px solid var(--color-bordure)', fontSize: '0.88rem', fontWeight: 600, cursor: 'pointer' }}>
                        Annuler
                      </button>
                      <button
                        onClick={confirmerResolution}
                        disabled={resolution.saving}
                        style={{ flex: 2, padding: '0.7rem', borderRadius: '0.55rem', background: '#16a34a', color: '#fff', border: 'none', fontSize: '0.92rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                        {resolution.saving
                          ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
                          : <><Unlock size={16} /> Confirmer la levée</>}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => ouvrirResolution(b.id)}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '0.65rem', background: '#16a34a', color: '#fff', border: 'none', fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    <Unlock size={18} /> Lever le blocage
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Blocages résolus (historique) ── */}
      {!loading && blocagesResolus.length > 0 && (
        <div style={{ marginBottom: '1.5rem' }}>
          <button
            onClick={() => setShowResolus(v => !v)}
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'none', border: 'none', cursor: 'pointer', padding: 0, marginBottom: showResolus ? '0.6rem' : 0 }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6b7f8f', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <CheckCircle size={14} color="#16a34a" /> Blocages levés ({blocagesResolus.length})
            </span>
            {showResolus ? <ChevronUp size={16} color="#6b7f8f" /> : <ChevronDown size={16} color="#6b7f8f" />}
          </button>

          {showResolus && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {blocagesResolus.map(b => (
                <div key={b.id} className="card" style={{ border: '1.5px solid #86efac', background: '#f0fdf4', opacity: 0.9 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                    <span style={{ fontWeight: 700, color: '#14532d', fontSize: '0.88rem' }}>
                      {BLOCAGE_LABELS[b.type as BlocageType] ?? b.type}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#6b7f8f', flexShrink: 0 }}>
                      Durée : {formatDuree(b.started_at, b.resolved_at)}
                    </span>
                  </div>

                  <p style={{ margin: '0 0 0.35rem', fontSize: '0.78rem', color: '#6b7f8f' }}>
                    {new Date(b.started_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                    {' '}&rarr;{' '}
                    {b.resolved_at ? new Date(b.resolved_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}
                    {' · Levé par '}<strong>{b.resolver_name ?? '—'}</strong>
                  </p>

                  {b.resolution_note && (
                    <p style={{ margin: '0 0 0.35rem', fontSize: '0.85rem', fontStyle: 'italic', color: '#15803d', background: '#dcfce7', borderRadius: '0.4rem', padding: '0.45rem 0.6rem' }}>
                      "{b.resolution_note}"
                    </p>
                  )}

                  {b.resolution_photo_url && (
                    <a href={b.resolution_photo_url} target="_blank" rel="noopener noreferrer">
                      <img src={b.resolution_photo_url} alt="Photo résolution"
                        style={{ width: '100%', maxHeight: '120px', objectFit: 'cover', borderRadius: '0.45rem', border: '1px solid #86efac', display: 'block' }} />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Compteurs signalements ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '1rem' }}>
        <div className="card" style={{ textAlign: 'center', padding: '0.85rem', background: nbAttente > 0 ? '#fee2e2' : undefined }}>
          <p style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: nbAttente > 0 ? '#dc2626' : '#6b7f8f' }}>
            {nbAttente}
          </p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>En attente</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '0.85rem' }}>
          <p style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800, color: '#16a34a' }}>{nbTraites}</p>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>Traités</p>
        </div>
      </div>

      {/* ── Filtres ── */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
        {([['attente', 'En attente'], ['traite', 'Traités'], ['tous', 'Tous']] as [Filtre, string][]).map(([f, label]) => (
          <button key={f} onClick={() => setFiltre(f)}
            style={{
              flex: 1, padding: '0.55rem', borderRadius: '0.65rem', border: '1.5px solid',
              borderColor: filtre === f ? 'var(--color-ydem)' : 'var(--color-bordure)',
              background:  filtre === f ? 'var(--color-ydem-light)' : 'var(--color-fond)',
              color:       filtre === f ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)',
              fontSize: '0.85rem', fontWeight: filtre === f ? 700 : 400, cursor: 'pointer',
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Liste signalements ── */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : filtrées.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <CheckCircle size={40} color="#16a34a" style={{ margin: '0 auto 0.75rem', display: 'block' }} />
          <p style={{ margin: 0, fontWeight: 600 }}>
            {filtre === 'attente' ? 'Aucun signalement en attente' : 'Aucun signalement'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {filtrées.map(r => {
            const lc = LEVEL_CFG[r.level] ?? LEVEL_CFG[1]
            return (
              <div key={r.id} className="card"
                style={{ border: `2px solid ${r.handled ? 'var(--color-bordure)' : lc.border}`, opacity: r.handled ? 0.75 : 1 }}>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', background: lc.bg, color: lc.color, borderRadius: '999px', padding: '0.25rem 0.85rem', fontSize: '0.82rem', fontWeight: 800 }}>
                    {r.level === 3 ? <ShieldAlert size={15} /> : r.level === 2 ? <AlertTriangle size={15} /> : <Info size={15} />}
                    {lc.label}
                  </span>
                  {r.handled && (
                    <span style={{ fontSize: '0.78rem', color: '#16a34a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <CheckCircle size={14} /> Traité
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                  <span style={{ color: lc.color }}>{KIND_ICONS[r.kind]}</span>
                  <span style={{ fontWeight: 700, fontSize: '1rem' }}>{KIND_LABELS[r.kind] ?? r.kind}</span>
                </div>

                {r.article && (
                  <div style={{ background: 'var(--color-fond)', borderRadius: '0.5rem', padding: '0.5rem 0.75rem', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.85rem' }}>
                      Article : <strong>{r.article}</strong>
                      {r.qty != null && <span style={{ color: 'var(--color-texte-doux)' }}> × {r.qty}</span>}
                    </span>
                  </div>
                )}

                {r.description && (
                  <div style={{ background: 'var(--color-fond)', borderRadius: '0.5rem', padding: '0.6rem 0.75rem', marginBottom: '0.5rem' }}>
                    <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.45 }}>{r.description}</p>
                  </div>
                )}

                {(r as { photo_url?: string }).photo_url && (
                  <a href={(r as { photo_url?: string }).photo_url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginBottom: '0.5rem' }}>
                    <img src={(r as { photo_url?: string }).photo_url} alt="Photo signalement"
                      style={{ width: '100%', maxHeight: '180px', objectFit: 'cover', borderRadius: '0.55rem', display: 'block', border: '1px solid var(--color-bordure)' }} />
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>Appuie pour agrandir</p>
                  </a>
                )}

                <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>
                  Par <strong>{r.user_name ?? '—'}</strong>
                  {r.worksite_name ? ` · ${r.worksite_name}` : ''}
                  {' · '}
                  {new Date(r.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
                  {' '}
                  {new Date(r.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </p>

                {!r.handled && (
                  <button onClick={() => marquerTraite(r.id)} disabled={handling === r.id}
                    style={{ width: '100%', padding: '0.75rem', borderRadius: '0.65rem', background: '#16a34a', color: '#fff', border: 'none', fontSize: '0.95rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                    {handling === r.id
                      ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                      : <><CheckCircle size={18} /> Marquer comme traité</>}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
