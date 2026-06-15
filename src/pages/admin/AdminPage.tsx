import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import type { User, Role } from '@/types'
import {
  Loader, Eye, EyeOff, KeyRound, CheckCircle, Archive,
  RotateCcw, UserCog, X, Shield,
} from 'lucide-react'

/* ── Types ──────────────────────────────────────────────────── */

type Tab = 'operateurs' | 'chefs' | 'direction' | 'archives'

const ROLE_LABELS: Record<Role, string> = {
  operator: 'Opérateur',
  chef:     'Chef d\'équipe',
  gestion:  'Direction',
  admin:    'Admin',
}

const ROLE_COLORS: Record<Role, { bg: string; color: string }> = {
  operator: { bg: '#e8f4fc', color: '#1e7aad' },
  chef:     { bg: '#dcfce7', color: '#16a34a' },
  gestion:  { bg: '#f3e8ff', color: '#7c3aed' },
  admin:    { bg: '#fee2e2', color: '#dc2626' },
}

/* ── Carte utilisateur ──────────────────────────────────────── */

function UserCard({ u, onRefresh, showFlash }: {
  u: User
  onRefresh: () => void
  showFlash: (msg: string) => void
}) {
  const [showPin,    setShowPin]    = useState(false)
  const [editPin,    setEditPin]    = useState(false)
  const [newPin,     setNewPin]     = useState('')
  const [editRole,   setEditRole]   = useState(false)
  const [newRole,    setNewRole]    = useState<Role>(u.role as Role)
  const [saving,     setSaving]     = useState(false)

  const isChef = u.role === 'chef' || u.role === 'admin'

  async function savePin() {
    if (newPin.length !== 4 || !/^\d{4}$/.test(newPin)) return
    setSaving(true)
    const { error } = await supabase.from('users').update({ pin: newPin }).eq('id', u.id)
    setSaving(false)
    if (!error) { setEditPin(false); setNewPin(''); showFlash(`PIN de ${u.name} mis à jour.`); onRefresh() }
  }

  async function saveRole() {
    if (newRole === u.role) { setEditRole(false); return }
    setSaving(true)
    const { error } = await supabase.from('users').update({ role: newRole }).eq('id', u.id)
    setSaving(false)
    if (!error) { setEditRole(false); showFlash(`Rôle de ${u.name} changé en ${ROLE_LABELS[newRole]}.`); onRefresh() }
  }

  async function toggleArchive() {
    const archived = !u.archived
    await supabase.from('users').update({ archived }).eq('id', u.id)
    showFlash(archived ? `${u.name} archivé.` : `${u.name} restauré.`)
    onRefresh()
  }

  const roleStyle = ROLE_COLORS[u.role as Role] ?? { bg: '#f1f5f9', color: '#64748b' }

  return (
    <div className="card" style={{ padding: '1rem', opacity: u.archived ? 0.65 : 1 }}>
      {/* En-tête : nom + rôle + archive */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
        <div style={{ width: '2.4rem', height: '2.4rem', borderRadius: '50%', flexShrink: 0, background: roleStyle.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.78rem', fontWeight: 700, color: roleStyle.color }}>
          {u.initials}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{u.name}</span>
            <span style={{ fontSize: '0.65rem', fontWeight: 700, background: roleStyle.bg, color: roleStyle.color, borderRadius: '999px', padding: '0.08rem 0.45rem' }}>
              {ROLE_LABELS[u.role as Role] ?? u.role}
            </span>
            {u.ghost_worker && (
              <span style={{ fontSize: '0.62rem', background: '#f1f5f9', color: 'var(--color-texte-doux)', border: '1px solid var(--color-bordure)', borderRadius: '3px', padding: '0.05rem 0.35rem', fontWeight: 600 }}>
                Sans compte
              </span>
            )}
          </div>
          {u.email && (
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>{u.email}</p>
          )}
        </div>
        <button onClick={toggleArchive} title={u.archived ? 'Restaurer' : 'Archiver'}
          style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.4rem', padding: '0.3rem 0.5rem', cursor: 'pointer', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.72rem', flexShrink: 0 }}>
          {u.archived ? <RotateCcw size={13} /> : <Archive size={13} />}
          {u.archived ? 'Restaurer' : 'Archiver'}
        </button>
      </div>

      {/* Changer de rôle */}
      <div style={{ marginTop: '0.75rem' }}>
        {editRole ? (
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <select value={newRole} onChange={e => setNewRole(e.target.value as Role)}
              style={{ flex: 1, padding: '0.45rem 0.6rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-ydem)', fontSize: '0.85rem', fontFamily: 'inherit', background: '#fff' }}>
              {(['operator', 'chef', 'gestion', 'admin'] as Role[]).map(r => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
            <button onClick={saveRole} disabled={saving}
              style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.45rem 0.75rem', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              {saving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <CheckCircle size={14} />}
              OK
            </button>
            <button onClick={() => { setEditRole(false); setNewRole(u.role as Role) }}
              style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.4rem', padding: '0.45rem 0.6rem', cursor: 'pointer', lineHeight: 0 }}>
              <X size={14} color="var(--color-texte-doux)" />
            </button>
          </div>
        ) : (
          <button onClick={() => { setEditRole(true); setNewRole(u.role as Role) }}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--color-fond)', border: '1.5px solid var(--color-bordure)', borderRadius: '0.45rem', padding: '0.4rem 0.75rem', cursor: 'pointer', fontSize: '0.78rem', color: 'var(--color-texte-doux)', fontWeight: 600 }}>
            <UserCog size={13} /> Changer le rôle
          </button>
        )}
      </div>

      {/* PIN (chefs et admins) */}
      {isChef && (
        <div style={{ marginTop: '0.65rem', padding: '0.6rem 0.8rem', background: '#f8fafc', borderRadius: '0.55rem', border: '1.5px solid var(--color-bordure)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: editPin ? '0.55rem' : 0 }}>
            <Shield size={14} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--color-texte-doux)', flex: 1 }}>PIN chef</span>
            {u.pin ? (
              <>
                <span style={{ fontFamily: 'monospace', fontSize: '1rem', fontWeight: 700, letterSpacing: '0.15em', color: 'var(--color-texte)' }}>
                  {showPin ? u.pin : '••••'}
                </span>
                <button onClick={() => setShowPin(v => !v)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.1rem', lineHeight: 0 }}>
                  {showPin ? <EyeOff size={15} color="var(--color-texte-doux)" /> : <Eye size={15} color="var(--color-texte-doux)" />}
                </button>
              </>
            ) : (
              <span style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600 }}>Non défini</span>
            )}
            <button onClick={() => { setEditPin(v => !v); setNewPin('') }}
              style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.35rem', padding: '0.25rem 0.5rem', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>
              <KeyRound size={12} /> {u.pin ? 'Changer' : 'Définir'}
            </button>
          </div>

          {editPin && (
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="number" min="0" max="9999" value={newPin}
                onChange={e => setNewPin(e.target.value.slice(0, 4))}
                placeholder="4 chiffres"
                style={{ width: '110px', padding: '0.5rem 0.65rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-ydem)', fontSize: '1.1rem', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.15em', textAlign: 'center', background: '#fff' }}
              />
              <button onClick={savePin} disabled={saving || newPin.length !== 4}
                style={{ background: '#16a34a', color: '#fff', border: 'none', borderRadius: '0.4rem', padding: '0.5rem 0.85rem', fontWeight: 700, fontSize: '0.85rem', cursor: newPin.length === 4 ? 'pointer' : 'not-allowed', opacity: newPin.length === 4 ? 1 : 0.5, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                {saving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <CheckCircle size={14} />} OK
              </button>
              <button onClick={() => { setEditPin(false); setNewPin('') }}
                style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.4rem', padding: '0.5rem 0.6rem', cursor: 'pointer', lineHeight: 0 }}>
                <X size={14} color="var(--color-texte-doux)" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ── Page principale ────────────────────────────────────────── */

export default function AdminPage() {
  const [users,   setUsers]   = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [tab,     setTab]     = useState<Tab>('chefs')
  const [flash,   setFlash]   = useState('')

  async function load() {
    setLoading(true)
    const { data } = await supabase.from('users').select('*').order('name')
    setUsers((data ?? []) as User[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function showFlash(msg: string) {
    setFlash(msg)
    setTimeout(() => setFlash(''), 2800)
  }

  const actifs    = users.filter(u => !u.archived)
  const archives  = users.filter(u =>  u.archived)
  const operateurs = actifs.filter(u => u.role === 'operator')
  const chefs      = actifs.filter(u => u.role === 'chef' || u.role === 'admin')
  const direction  = actifs.filter(u => u.role === 'gestion')

  const liste = tab === 'operateurs' ? operateurs
              : tab === 'chefs'      ? chefs
              : tab === 'direction'  ? direction
              : archives

  const TABS: { id: Tab; label: string }[] = [
    { id: 'chefs',      label: `Chefs (${chefs.length})` },
    { id: 'operateurs', label: `Opérateurs (${operateurs.length})` },
    { id: 'direction',  label: `Direction (${direction.length})` },
    { id: 'archives',   label: `Archivés (${archives.length})` },
  ]

  return (
    <div style={{ paddingBottom: '1.5rem' }}>

      {flash && (
        <div style={{ position: 'fixed', top: '1rem', left: '50%', transform: 'translateX(-50%)', background: '#1e293b', color: '#fff', padding: '0.6rem 1.25rem', borderRadius: '0.65rem', fontSize: '0.85rem', fontWeight: 600, zIndex: 600, boxShadow: '0 4px 16px rgba(0,0,0,0.25)', whiteSpace: 'nowrap' }}>
          {flash}
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '1rem' }}>
        <Shield size={20} color="var(--color-ydem-dark)" />
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Administration</h1>
      </div>

      {/* Onglets */}
      <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding: '0.4rem 0.85rem', borderRadius: '999px', border: '1.5px solid', borderColor: tab === t.id ? 'var(--color-ydem)' : 'var(--color-bordure)', background: tab === t.id ? 'var(--color-ydem-light)' : 'var(--color-fond)', color: tab === t.id ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)', fontSize: '0.8rem', fontWeight: tab === t.id ? 700 : 400, cursor: 'pointer' }}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : liste.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0 }}>Aucun utilisateur dans cette catégorie.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {liste.map(u => (
            <UserCard key={u.id} u={u} onRefresh={load} showFlash={showFlash} />
          ))}
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
