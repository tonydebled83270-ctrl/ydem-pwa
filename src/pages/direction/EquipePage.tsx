import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import type { User, Worksite, Agence } from '@/types'
import {
  UserPlus, Archive, RotateCcw, Loader, CheckCircle, X,
  AlertTriangle, HardHat, User as UserIcon, Building2,
} from 'lucide-react'

/* ── Helpers ──────────────────────────────────────────────────── */

function initiales(name: string): string {
  return name.trim().split(/\s+/).map(w => w[0]?.toUpperCase() ?? '').join('').slice(0, 2)
}

type Tab = 'actifs' | 'chefs' | 'archives' | 'demo' | 'agences'

/* ── Composant principal ──────────────────────────────────────── */

export default function EquipePage() {
  const [users,      setUsers]      = useState<User[]>([])
  const [worksites,  setWorksites]  = useState<Worksite[]>([])
  const [agences,    setAgences]    = useState<Agence[]>([])
  const [loading,    setLoading]    = useState(true)
  const [tab,        setTab]        = useState<Tab>('actifs')
  const [showCreate, setShowCreate] = useState(false)
  const [saving,     setSaving]     = useState(false)
  const [flash,      setFlash]      = useState('')

  /* Form création */
  const [nom,      setNom]      = useState('')
  const [initials, setInitials] = useState('')
  const [errForm,  setErrForm]  = useState('')

  /* ── Chargement ── */

  async function load() {
    setLoading(true)
    const [{ data: u }, { data: w }, { data: ag }] = await Promise.all([
      supabase.from('users').select('id,name,initials,role,archived,is_demo,current_worksite_id,agence_id,ghost_worker').in('role', ['operator', 'chef', 'admin']).order('name'),
      supabase.from('worksites').select('id,name,status').neq('status', 'termine').order('name'),
      supabase.from('agences').select('*').order('name'),
    ])
    setUsers((u ?? []) as User[])
    setWorksites((w ?? []) as Worksite[])
    setAgences((ag ?? []) as Agence[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  function showFlash(msg: string) {
    setFlash(msg)
    setTimeout(() => setFlash(''), 2800)
  }

  /* ── Création ouvrier sans compte ── */

  async function creer() {
    if (!nom.trim()) { setErrForm('Le nom est requis.'); return }
    setSaving(true); setErrForm('')
    const ini = initials.trim() || initiales(nom)
    const { error } = await supabase.from('users').insert({
      name:         nom.trim(),
      initials:     ini.toUpperCase(),
      role:         'operator',
      email:        null,
      ghost_worker: true,
      archived:     false,
      is_demo:      false,
    })
    setSaving(false)
    if (error) { setErrForm("Erreur lors de la création."); return }
    setNom(''); setInitials(''); setShowCreate(false)
    showFlash(`${nom.trim()} ajouté à l'équipe.`)
    await load()
  }

  /* ── Archiver / Restaurer ── */

  async function archiver(u: User, archived: boolean) {
    await supabase.from('users').update({ archived }).eq('id', u.id)
    showFlash(archived ? `${u.name} archivé.` : `${u.name} restauré.`)
    await load()
  }

  /* ── Assigner chantier ── */

  async function assignerChantier(u: User, worksiteId: string | null) {
    await supabase.from('users').update({ current_worksite_id: worksiteId }).eq('id', u.id)
    showFlash(worksiteId
      ? `${u.name} assigné au chantier.`
      : `${u.name} retiré de son chantier.`)
    await load()
  }

  /* ── Archiver tous les comptes démo ── */

  async function archiverTousDemo() {
    const demoIds = users.filter(u => u.is_demo).map(u => u.id)
    if (demoIds.length === 0) return
    await supabase.from('users').update({ archived: true }).in('id', demoIds)
    showFlash(`${demoIds.length} compte(s) démo archivé(s).`)
    await load()
  }

  /* ── Filtres ── */

  const operateurs = users.filter(u => u.role === 'operator' && !u.archived && !u.is_demo)
  const chefs      = users.filter(u => (u.role === 'chef' || u.role === 'admin') && !u.archived && !u.is_demo)
  const actifs     = [...operateurs]
  const archives   = users.filter(u => u.archived && !u.is_demo)
  const demo       = users.filter(u => u.is_demo)

  const listeAffichee = tab === 'actifs' ? actifs : tab === 'chefs' ? chefs : tab === 'archives' ? archives : demo

  /* ── Rendu ── */

  return (
    <div style={{ paddingBottom: '1.5rem' }}>

      {/* Flash */}
      {flash && (
        <div style={{ position: 'fixed', top: '1rem', left: '50%', transform: 'translateX(-50%)', background: '#1e293b', color: '#fff', padding: '0.6rem 1.25rem', borderRadius: '0.65rem', fontSize: '0.85rem', fontWeight: 600, zIndex: 600, boxShadow: '0 4px 16px rgba(0,0,0,0.25)', whiteSpace: 'nowrap' }}>
          {flash}
        </div>
      )}

      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Équipe</h1>
        <button onClick={() => { setShowCreate(true); setNom(''); setInitials(''); setErrForm('') }}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.55rem', padding: '0.5rem 0.9rem', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer' }}>
          <UserPlus size={16} /> Nouvel ouvrier
        </button>
      </div>

      {/* Note admin */}
      <div style={{ background: '#f8fafc', border: '1px solid var(--color-bordure)', borderRadius: '0.65rem', padding: '0.6rem 0.9rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <Building2 size={14} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
        <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>
          Vue d'ensemble de l'équipe. Les chefs sont dans l'onglet <strong>Chefs</strong>. La gestion des comptes et des PIN se fait dans <strong>Plus → Administration</strong>.
        </p>
      </div>

      {/* Onglets */}
      <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '1rem' }}>
        {([
          { id: 'actifs',   label: `Opérateurs (${operateurs.length})` },
          { id: 'chefs',    label: `Chefs (${chefs.length})` },
          { id: 'archives', label: `Archivés (${archives.length})` },
          { id: 'agences',  label: `Agences (${agences.length})` },
          { id: 'demo',     label: `Démo (${demo.filter(u => !u.archived).length})` },
        ] as { id: Tab; label: string }[]).map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            style={{ padding: '0.4rem 0.85rem', borderRadius: '999px', border: '1.5px solid', borderColor: tab === t.id ? 'var(--color-ydem)' : 'var(--color-bordure)', background: tab === t.id ? 'var(--color-ydem-light)' : 'var(--color-fond)', color: tab === t.id ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)', fontSize: '0.8rem', fontWeight: tab === t.id ? 700 : 400, cursor: 'pointer' }}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Vue Agences ── */}
      {tab === 'agences' && (
        <GestionAgences
          agences={agences}
          users={actifs}
          onRefresh={load}
          showFlash={showFlash}
        />
      )}

      {/* Bannière démo */}
      {tab === 'demo' && demo.some(u => !u.archived) && (
        <div style={{ background: '#fff7ed', border: '1.5px solid #fb923c', borderRadius: '0.75rem', padding: '0.8rem 1rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.55rem' }}>
            <AlertTriangle size={16} color="#ea580c" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#92400e', fontWeight: 600 }}>
              Ces comptes ont été créés lors de la démonstration. Archivez-les une fois votre équipe réelle configurée.
            </p>
          </div>
          <p style={{ margin: '0 0 0.65rem', fontSize: '0.75rem', color: '#b45309', lineHeight: 1.45 }}>
            Pour les supprimer <em>définitivement</em> (compte de connexion) : Supabase → Authentication → Users → sélectionner → Delete user.
          </p>
          <button onClick={archiverTousDemo}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.45rem 0.85rem', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer' }}>
            <Archive size={14} /> Archiver tous les comptes démo
          </button>
        </div>
      )}

      {/* Liste */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem 0' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : listeAffichee.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--color-texte-doux)' }}>
          <UserIcon size={32} style={{ margin: '0 auto 0.6rem', display: 'block', opacity: 0.25 }} />
          <p style={{ margin: 0, fontSize: '0.88rem' }}>
            {tab === 'actifs'   ? 'Aucun ouvrier actif. Crée-en un ci-dessus.'
             : tab === 'chefs'   ? 'Aucun chef actif. Les chefs sont créés dans Administration.'
             : tab === 'archives' ? 'Aucun membre archivé.'
             : 'Tous les comptes démo sont archivés.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {listeAffichee.map(u => (
            <WorkerCard
              key={u.id}
              worker={u}
              worksites={worksites}
              agences={agences}
              isArchived={!!u.archived}
              onArchive={archived => archiver(u, archived)}
              onAssign={wsId => assignerChantier(u, wsId)}
            />
          ))}
        </div>
      )}

      {/* ── Modal création ── */}
      {showCreate && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
          onClick={e => { if (e.target === e.currentTarget) setShowCreate(false) }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: '480px', borderRadius: '1rem 1rem 0 0', padding: '1.25rem 1.25rem 2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <span style={{ fontWeight: 700, fontSize: '1rem' }}>Nouvel ouvrier</span>
              <button onClick={() => setShowCreate(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', lineHeight: 0 }}>
                <X size={20} color="var(--color-texte-doux)" />
              </button>
            </div>

            {/* Info sans compte */}
            <div style={{ background: 'var(--color-fond)', borderRadius: '0.65rem', padding: '0.65rem 0.85rem', marginBottom: '0.9rem', display: 'flex', gap: '0.5rem' }}>
              <HardHat size={15} color="var(--color-texte-doux)" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-texte-doux)', lineHeight: 1.45 }}>
                Cet ouvrier n'aura <strong>pas de compte app</strong> — il sera uniquement dans la liste pour le suivi des heures. Pour créer un compte avec connexion, utilise Supabase → Authentication.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.88rem' }}>Nom complet *</label>
                <input value={nom} onChange={e => { setNom(e.target.value); setInitials(initiales(e.target.value)) }}
                  placeholder="Jean Bertin"
                  style={{ width: '100%', boxSizing: 'border-box', padding: '0.65rem 0.75rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.95rem', fontFamily: 'inherit' }} />
              </div>
              <div>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.3rem', fontSize: '0.88rem' }}>Initiales</label>
                <input value={initials} onChange={e => setInitials(e.target.value.toUpperCase().slice(0, 2))}
                  placeholder="JB" maxLength={2}
                  style={{ width: '72px', boxSizing: 'border-box', padding: '0.65rem 0.75rem', borderRadius: '0.5rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.95rem', fontFamily: 'inherit', textAlign: 'center', fontWeight: 700, letterSpacing: '0.05em' }} />
              </div>

              {errForm && <p style={{ margin: 0, color: '#dc2626', fontSize: '0.82rem' }}>{errForm}</p>}

              <button onClick={creer} disabled={saving || !nom.trim()}
                style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.65rem', padding: '0.85rem', fontSize: '0.95rem', fontWeight: 700, cursor: saving || !nom.trim() ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', opacity: saving || !nom.trim() ? 0.7 : 1 }}>
                {saving ? <><Loader size={17} style={{ animation: 'spin 1s linear infinite' }} /> Création…</> : <><CheckCircle size={17} /> Ajouter à l'équipe</>}
              </button>
            </div>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}

/* ── Gestion des agences d'intérim ───────────────────────────── */

function GestionAgences({ agences, users, onRefresh, showFlash }: {
  agences: Agence[]
  users: User[]
  onRefresh: () => void
  showFlash: (msg: string) => void
}) {
  const [nom,          setNom]          = useState('')
  const [email,        setEmail]        = useState('')
  const [saving,       setSaving]       = useState(false)
  const [editId,       setEditId]       = useState<string | null>(null)
  const [editNom,      setEditNom]      = useState('')
  const [editEmail,    setEditEmail]    = useState('')
  const [editSaving,   setEditSaving]   = useState(false)
  const [confirmDel,   setConfirmDel]   = useState<string | null>(null)

  /* Nb d'intérimaires par agence */
  function nbMembers(agId: string) {
    return users.filter(u => u.agence_id === agId).length
  }

  async function creerAgence() {
    if (!nom.trim()) return
    setSaving(true)
    const { error } = await supabase.from('agences').insert({ name: nom.trim(), contact_email: email.trim() || null })
    setSaving(false)
    if (!error) { setNom(''); setEmail(''); showFlash(`Agence "${nom.trim()}" créée.`); onRefresh() }
  }

  function ouvrirEdit(ag: Agence) {
    setEditId(ag.id); setEditNom(ag.name); setEditEmail(ag.contact_email ?? '')
  }

  async function sauvegarderEdit() {
    if (!editId || !editNom.trim()) return
    setEditSaving(true)
    const { error } = await supabase.from('agences').update({ name: editNom.trim(), contact_email: editEmail.trim() || null }).eq('id', editId)
    setEditSaving(false)
    if (!error) { setEditId(null); showFlash('Agence modifiée.'); onRefresh() }
  }

  async function supprimerAgence(ag: Agence) {
    /* Retirer l'agence de tous les intérimaires d'abord */
    await supabase.from('users').update({ agence_id: null }).eq('agence_id', ag.id)
    const { error } = await supabase.from('agences').delete().eq('id', ag.id)
    setConfirmDel(null)
    if (!error) { showFlash(`Agence "${ag.name}" supprimée. Les intérimaires sont repassés en Permanent YDEM.`); onRefresh() }
  }

  const inp: React.CSSProperties = {
    flex: 1, padding: '0.55rem 0.7rem', borderRadius: '0.45rem',
    border: '1.5px solid var(--color-bordure)', fontSize: '0.85rem',
    fontFamily: 'inherit', background: 'var(--color-fond)', color: 'var(--color-texte)',
    outline: 'none', boxSizing: 'border-box',
  }

  return (
    <div>
      {/* Formulaire ajout */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        <p style={{ margin: '0 0 0.75rem', fontWeight: 700, fontSize: '0.88rem' }}>Nouvelle agence</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          <input style={inp} placeholder="Nom de l'agence *" value={nom} onChange={e => setNom(e.target.value)} />
          <input style={inp} placeholder="Email de contact (optionnel)" value={email} onChange={e => setEmail(e.target.value)} type="email" />
          <button
            onClick={creerAgence} disabled={saving || !nom.trim()}
            style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.5rem', padding: '0.6rem', fontWeight: 700, fontSize: '0.88rem', cursor: nom.trim() ? 'pointer' : 'not-allowed', opacity: nom.trim() ? 1 : 0.6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
            {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : '+ Ajouter l\'agence'}
          </button>
        </div>
      </div>

      {/* Liste des agences */}
      {agences.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
          <p style={{ margin: 0 }}>Aucune agence. Crée-en une ci-dessus.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {agences.map(ag => {
            const nb     = nbMembers(ag.id)
            const isEdit = editId === ag.id

            return (
              <div key={ag.id} className="card" style={{ padding: '0.9rem 1rem' }}>
                {isEdit ? (
                  /* Mode édition */
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <input style={inp} value={editNom} onChange={e => setEditNom(e.target.value)} placeholder="Nom *" />
                    <input style={inp} value={editEmail} onChange={e => setEditEmail(e.target.value)} placeholder="Email de contact" type="email" />
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={() => setEditId(null)} style={{ flex: 1, padding: '0.5rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', background: 'var(--color-fond)', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem' }}>
                        Annuler
                      </button>
                      <button onClick={sauvegarderEdit} disabled={editSaving || !editNom.trim()}
                        style={{ flex: 2, padding: '0.5rem', borderRadius: '0.45rem', border: 'none', background: 'var(--color-ydem)', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                        {editSaving ? <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} /> : '✓ Sauvegarder'}
                      </button>
                    </div>
                  </div>
                ) : confirmDel === ag.id ? (
                  /* Confirmation suppression */
                  <div>
                    <p style={{ margin: '0 0 0.6rem', fontSize: '0.85rem', fontWeight: 600, color: '#dc2626' }}>
                      Supprimer "{ag.name}" ?{nb > 0 ? ` Les ${nb} intérimaire(s) seront repassés en "Permanent YDEM".` : ''}
                    </p>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button onClick={() => setConfirmDel(null)} style={{ flex: 1, padding: '0.5rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', background: 'var(--color-fond)', cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem' }}>
                        Annuler
                      </button>
                      <button onClick={() => supprimerAgence(ag)}
                        style={{ flex: 2, padding: '0.5rem', borderRadius: '0.45rem', border: 'none', background: '#dc2626', color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: '0.82rem' }}>
                        Oui, supprimer
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Vue normale */
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>{ag.name}</p>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
                        {ag.contact_email ?? 'Pas d\'email'} · {nb} intérimaire{nb !== 1 ? 's' : ''}
                      </p>
                    </div>
                    <button onClick={() => ouvrirEdit(ag)}
                      style={{ padding: '0.35rem 0.7rem', borderRadius: '0.4rem', border: '1.5px solid var(--color-bordure)', background: 'none', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-texte-doux)' }}>
                      Modifier
                    </button>
                    <button onClick={() => setConfirmDel(ag.id)}
                      style={{ padding: '0.35rem 0.7rem', borderRadius: '0.4rem', border: '1.5px solid #fca5a5', background: '#fee2e2', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 600, color: '#dc2626' }}>
                      Supprimer
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ── Carte ouvrier ────────────────────────────────────────────── */

function WorkerCard({ worker, worksites, agences, isArchived, onArchive, onAssign }: {
  worker: User
  worksites: Worksite[]
  agences: Agence[]
  isArchived: boolean
  onArchive: (archived: boolean) => void
  onAssign: (worksiteId: string | null) => void
}) {
  const [saving,       setSaving]       = useState(false)
  const [savingAgence, setSavingAgence] = useState(false)
  const [agenceId,     setAgenceId]     = useState(worker.agence_id ?? '')

  async function handleAssign(val: string) {
    setSaving(true)
    await onAssign(val === '' ? null : val)
    setSaving(false)
  }

  async function handleAgence(val: string) {
    setSavingAgence(true)
    const { error } = await supabase
      .from('users')
      .update({ agence_id: val === '' ? null : val })
      .eq('id', worker.id)
    setSavingAgence(false)
    if (!error) setAgenceId(val)
  }

  const currentWsName = worksites.find(w => w.id === worker.current_worksite_id)?.name
  const currentAgence = agences.find(a => a.id === agenceId)

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', opacity: isArchived ? 0.65 : 1 }}>
      {/* Ligne principale */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        {/* Avatar initiales */}
        <div style={{ width: '40px', height: '40px', borderRadius: '999px', background: worker.ghost_worker ? '#f1f5f9' : 'var(--color-ydem-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: `1.5px solid ${worker.ghost_worker ? 'var(--color-bordure)' : 'var(--color-ydem)'}` }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 800, color: worker.ghost_worker ? 'var(--color-texte-doux)' : 'var(--color-ydem-dark)' }}>
            {worker.initials}
          </span>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>{worker.name}</span>
            {worker.ghost_worker && (
              <span style={{ fontSize: '0.62rem', background: '#f1f5f9', color: 'var(--color-texte-doux)', border: '1px solid var(--color-bordure)', borderRadius: '3px', padding: '0.05rem 0.35rem', fontWeight: 600 }}>
                Sans compte
              </span>
            )}
            {worker.is_demo && (
              <span style={{ fontSize: '0.62rem', background: '#fff7ed', color: '#ea580c', border: '1px solid #fb923c', borderRadius: '3px', padding: '0.05rem 0.35rem', fontWeight: 600 }}>
                Démo
              </span>
            )}
          </div>
          {worker.email && (
            <span style={{ fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>{worker.email}</span>
          )}
        </div>

        {/* Bouton archiver / restaurer */}
        <button onClick={() => onArchive(!isArchived)}
          title={isArchived ? 'Restaurer' : 'Archiver'}
          style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.45rem', padding: '0.35rem 0.55rem', cursor: 'pointer', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', flexShrink: 0 }}>
          {isArchived ? <RotateCcw size={14} /> : <Archive size={14} />}
          {isArchived ? 'Restaurer' : 'Archiver'}
        </button>
      </div>

      {/* Ligne affectation chantier */}
      {!isArchived && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <HardHat size={13} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
          <select
            value={worker.current_worksite_id ?? ''}
            onChange={e => handleAssign(e.target.value)}
            disabled={saving}
            style={{ flex: 1, padding: '0.45rem 0.6rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.82rem', background: 'var(--color-fond)', color: currentWsName ? 'var(--color-texte)' : 'var(--color-texte-doux)', cursor: 'pointer', fontFamily: 'inherit' }}>
            <option value="">Aucun chantier assigné</option>
            {worksites.map(w => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </select>
          {saving && <Loader size={14} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)', flexShrink: 0 }} />}
        </div>
      )}

      {/* Ligne agence intérim */}
      {!isArchived && agences.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Building2 size={13} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
          <select
            value={agenceId}
            onChange={e => handleAgence(e.target.value)}
            disabled={savingAgence}
            style={{ flex: 1, padding: '0.45rem 0.6rem', borderRadius: '0.45rem', border: `1.5px solid ${currentAgence ? '#7c3aed' : 'var(--color-bordure)'}`, fontSize: '0.82rem', background: currentAgence ? '#f5f3ff' : 'var(--color-fond)', color: currentAgence ? '#7c3aed' : 'var(--color-texte-doux)', cursor: 'pointer', fontFamily: 'inherit', fontWeight: currentAgence ? 700 : 400 }}>
            <option value="">Permanent YDEM</option>
            {agences.map(ag => (
              <option key={ag.id} value={ag.id}>{ag.name}</option>
            ))}
          </select>
          {savingAgence && <Loader size={14} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)', flexShrink: 0 }} />}
        </div>
      )}
    </div>
  )
}
