import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import type { User, TimeEntry, Agence } from '@/types'
import { ChevronLeft, ChevronRight, Printer, Loader, AlertCircle, AlertTriangle, ArrowLeft } from 'lucide-react'
import logoYdem from '@/assets/logo-ydem.png'

/* ─── Helpers dates ────────────────────────────────────────── */

function lundiDeSemaine(offset = 0): Date {
  const now = new Date()
  const day = now.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const d = new Date(now)
  d.setDate(now.getDate() + diff + offset * 7)
  d.setHours(0, 0, 0, 0)
  return d
}

function dateStr(d: Date): string {
  return d.toISOString().split('T')[0]
}

function joursDesSemaine(lundi: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(lundi)
    d.setDate(lundi.getDate() + i)
    return d
  })
}

function labelDateCourt(d: Date): string {
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
}

function labelDateLong(d: Date): string {
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

const JOURS_COURTS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.']

/* ─── Helpers heures ───────────────────────────────────────── */

function calcH(e: Pick<TimeEntry, 'clock_in' | 'clock_out' | 'pause_min'>): number | null {
  if (!e.clock_in || !e.clock_out) return null
  const [ih, im] = e.clock_in.split(':').map(Number)
  const [oh, om] = e.clock_out.split(':').map(Number)
  return Math.max(0, (oh * 60 + om - ih * 60 - im - (e.pause_min ?? 0)) / 60)
}

function fmtH(h: number): string {
  return `${Math.floor(h)}h${Math.round((h % 1) * 60).toString().padStart(2, '0')}`
}

function fmt5(t: string | null | undefined): string {
  return t ? t.substring(0, 5) : '—'
}

/* ─── Génération du HTML d'impression ─────────────────────── */

function genererHtmlPDF({
  titre, email, users, jours, entriesParUser, semaineLabel, logoUrl,
}: {
  titre: string
  email: string | null
  users: User[]
  jours: Date[]
  entriesParUser: Map<string, Map<string, TimeEntry>>
  semaineLabel: string
  logoUrl: string
}): string {
  const totalGroupe = users.reduce((s, u) => {
    const map = entriesParUser.get(u.id)
    if (!map) return s
    for (const e of map.values()) s += calcH(e) ?? 0
    return s
  }, 0)

  const dateGen = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

  function lignesPersonne(u: User): string {
    const map = entriesParUser.get(u.id)
    const totalU = map
      ? [...map.values()].reduce((s, e) => s + (calcH(e) ?? 0), 0)
      : 0

    const lignes = jours.map((j, i) => {
      const e = map?.get(dateStr(j))
      if (!e) return `
        <tr style="color:#94a3b8;">
          <td style="padding:5px 8px;font-weight:600;">${JOURS_COURTS[i]}</td>
          <td style="padding:5px 8px;">${labelDateCourt(j)}</td>
          <td colspan="4" style="padding:5px 8px;font-style:italic;">Absent</td>
        </tr>`

      const h   = calcH(e)
      const cor = !!e.corrected_at
      const man = e.source === 'manuelle' && !cor
      const rowBg = cor || man ? 'background:#fffbeb;' : ''
      const anomTag = cor
        ? `<span style="color:#7c3aed;font-size:9px;font-weight:700;"> ⚠ CORRIGÉ${e.correction_reason ? ' : ' + e.correction_reason : ''}</span>`
        : man
        ? `<span style="color:#d97706;font-size:9px;font-weight:700;"> ⚠ MANUEL${e.correction_reason ? ' : ' + e.correction_reason : ''}</span>`
        : ''
      const validTag = e.validated_at ? `<span style="color:#16a34a;font-size:10px;"> ✓</span>` : ''

      return `
        <tr style="${rowBg}">
          <td style="padding:5px 8px;font-weight:600;">${JOURS_COURTS[i]}</td>
          <td style="padding:5px 8px;color:#64748b;">${labelDateCourt(j)}</td>
          <td style="padding:5px 8px;">${fmt5(e.clock_in)}</td>
          <td style="padding:5px 8px;">${fmt5(e.clock_out)}</td>
          <td style="padding:5px 8px;color:#64748b;">${(e.pause_min ?? 0) > 0 ? e.pause_min + 'min' : '—'}</td>
          <td style="padding:5px 8px;font-weight:700;color:#1e7aad;text-align:right;">
            ${h !== null ? fmtH(h) : '…'}${anomTag}${validTag}
          </td>
        </tr>`
    }).join('')

    return `
      <div style="margin-bottom:20px;break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;align-items:center;background:#f0f9ff;padding:8px 10px;border-radius:6px;margin-bottom:4px;">
          <span style="font-weight:700;font-size:12pt;">${u.name}</span>
          <span style="font-weight:800;font-size:13pt;color:#3FA0D6;">${totalU > 0 ? fmtH(totalU) : '—'}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:10pt;">
          <thead>
            <tr style="border-bottom:1px solid #e2e8f0;color:#64748b;font-size:9pt;">
              <th style="padding:4px 8px;text-align:left;font-weight:600;">Jour</th>
              <th style="padding:4px 8px;text-align:left;font-weight:600;">Date</th>
              <th style="padding:4px 8px;text-align:left;font-weight:600;">Arrivée</th>
              <th style="padding:4px 8px;text-align:left;font-weight:600;">Départ</th>
              <th style="padding:4px 8px;text-align:left;font-weight:600;">Pause</th>
              <th style="padding:4px 8px;text-align:right;font-weight:600;">Total</th>
            </tr>
          </thead>
          <tbody>${lignes}</tbody>
        </table>
      </div>`
  }

  const corps = users.map(lignesPersonne).join('')

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <title>Récap heures — ${titre} — ${semaineLabel}</title>
  <style>
    * { margin:0; padding:0; box-sizing:border-box; }
    body { font-family:Arial,Helvetica,sans-serif; font-size:11pt; color:#1a1a1a; background:#f8fafc; }
    .page { max-width:820px; margin:0 auto; background:#fff; padding:1.5cm 2cm; }
    .toolbar { background:#1e293b; padding:12px 24px; display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; z-index:10; }
    .toolbar-title { color:#94a3b8; font-size:13px; }
    .btn-print { background:#3FA0D6; color:#fff; border:none; padding:9px 22px; border-radius:6px; font-size:14px; font-weight:700; cursor:pointer; display:flex; align-items:center; gap:8px; }
    .btn-print:hover { background:#1e7aad; }
    @media print {
      .toolbar { display:none !important; }
      body { background:#fff; }
      .page { max-width:none; margin:0; padding:0; }
      @page { margin:1.5cm; size:A4 portrait; }
    }
  </style>
</head>
<body>

  <!-- Barre d'outils (masquée à l'impression) -->
  <div class="toolbar">
    <span class="toolbar-title">Prévisualisation — ${titre}</span>
    <button class="btn-print" onclick="window.print()">
      🖨️ Imprimer / Enregistrer PDF
    </button>
  </div>

  <div class="page">

  <!-- En-tête avec logo -->
  <div style="border-bottom:3px solid #3FA0D6;padding-bottom:14px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:flex-start;">
    <div style="display:flex;align-items:center;gap:10px;">
      <img src="${logoUrl}" alt="Ydem" style="height:44px;object-fit:contain;" />
      <div style="font-size:8pt;color:#64748b;line-height:1.5;">Sablage · Peinture anticorrosion<br/>Région PACA</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:13pt;font-weight:700;">Récapitulatif heures</div>
      <div style="font-size:10pt;color:#3FA0D6;font-weight:600;margin-top:2px;">${semaineLabel}</div>
      <div style="font-size:8pt;color:#94a3b8;margin-top:3px;">Généré le ${dateGen}</div>
    </div>
  </div>

  <!-- Destinataire -->
  <div style="display:flex;justify-content:space-between;align-items:center;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin-bottom:24px;">
    <div>
      <div style="font-size:9pt;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px;">Document pour</div>
      <div style="font-size:14pt;font-weight:700;">${titre}</div>
      ${email ? `<div style="font-size:9pt;color:#64748b;margin-top:2px;">${email}</div>` : ''}
    </div>
    <div style="text-align:right;">
      <div style="font-size:9pt;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:3px;">Total semaine</div>
      <div style="font-size:22pt;font-weight:800;color:#3FA0D6;">${fmtH(totalGroupe)}</div>
      <div style="font-size:9pt;color:#64748b;">${users.length} personne${users.length > 1 ? 's' : ''}</div>
    </div>
  </div>

  <!-- Corps : une section par personne -->
  ${corps}

  <!-- Pied de page -->
  <div style="margin-top:24px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:8pt;color:#94a3b8;">
    <span>YDEM — Document confidentiel</span>
    <span>⚠ CORRIGÉ / MANUEL = signale une anomalie de pointage</span>
    <span>✓ = validé par le chef d'équipe</span>
  </div>

  </div><!-- fin .page -->
</body>
</html>`
}

/* ─── Page principale ──────────────────────────────────────── */

export default function RecapHebdoPage() {
  const navigate = useNavigate()

  const [semOffset, setSemOffset] = useState(0)
  const [users,     setUsers]     = useState<User[]>([])
  const [agences,   setAgences]   = useState<Agence[]>([])
  const [entries,   setEntries]   = useState<TimeEntry[]>([])
  const [loading,   setLoading]   = useState(true)

  const lundi         = lundiDeSemaine(semOffset)
  const jours         = joursDesSemaine(lundi)
  const debut         = dateStr(jours[0])
  const fin           = dateStr(jours[6])
  const semaineLabel  = `Du ${labelDateLong(jours[0])} au ${labelDateLong(jours[6])}`
  const isCurrentWeek = semOffset === 0

  const load = useCallback(async () => {
    setLoading(true)
    const [{ data: u }, { data: ag }, { data: te }] = await Promise.all([
      supabase.from('users').select('id,name,agence_id').in('role', ['operator', 'chef']).or('archived.is.null,archived.eq.false').neq('is_demo', true).neq('ghost_worker', true).order('name'),
      supabase.from('agences').select('*').order('name'),
      supabase.from('timeentries').select('user_id,date,clock_in,clock_out,pause_min,source,corrected_at,correction_reason,validated_at').gte('date', debut).lte('date', fin),
    ])
    setUsers((u ?? []) as User[])
    setAgences((ag ?? []) as Agence[])
    setEntries((te ?? []) as TimeEntry[])
    setLoading(false)
  }, [debut, fin])

  useEffect(() => { load() }, [load])

  /* Index : user_id → date → entry */
  const entriesParUser = new Map<string, Map<string, TimeEntry>>()
  for (const e of entries) {
    if (!entriesParUser.has(e.user_id)) entriesParUser.set(e.user_id, new Map())
    entriesParUser.get(e.user_id)!.set(e.date, e)
  }

  /* Groupes */
  const permanents  = users.filter(u => !u.agence_id)
  const parAgence   = new Map<string, User[]>()
  for (const ag of agences) parAgence.set(ag.id, [])
  for (const u of users)    {
    if (u.agence_id && parAgence.has(u.agence_id)) parAgence.get(u.agence_id)!.push(u)
  }
  const agencesActives = agences.filter(ag => (parAgence.get(ag.id) ?? []).length > 0)

  const totalAnomalies = entries.filter(e => e.source === 'manuelle' || e.corrected_at).length

  /* Ouvrir le PDF dans une nouvelle fenêtre */
  function ouvrirPDF(groupe: User[], titre: string, email: string | null) {
    const logoUrl = window.location.origin + logoYdem
    const html = genererHtmlPDF({ titre, email, users: groupe, jours, entriesParUser, semaineLabel, logoUrl })
    const win  = window.open('', '_blank', 'width=900,height=700')
    if (!win) { alert('Autorise les popups pour générer le PDF.'); return }
    win.document.write(html)
    win.document.close()
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100svh', background: 'var(--color-fond)' }}>

      {/* En-tête plein écran */}
      <header className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <button onClick={() => navigate('/direction/equipe')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)', display: 'flex' }}>
            <ArrowLeft size={22} />
          </button>
          <img src={logoYdem} alt="Ydem" style={{ height: '34px', objectFit: 'contain' }} />
          <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>Récap heures</span>
        </div>
      </header>

      <div style={{ flex: 1, overflowY: 'auto', padding: '0.85rem 0.85rem 2rem' }}>

      {/* Navigation semaine */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', background: 'var(--color-ydem-light)', borderRadius: '0.75rem', padding: '0.65rem 0.85rem' }}>
        <button onClick={() => setSemOffset(o => o - 1)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-ydem-dark)', display: 'flex' }}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem', color: 'var(--color-ydem-dark)' }}>
            {isCurrentWeek ? 'Semaine en cours' : `Semaine du ${debut}`}
          </p>
          <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--color-texte-doux)' }}>
            {labelDateCourt(jours[0])} → {labelDateCourt(jours[6])}
          </p>
        </div>
        <button onClick={() => { if (!isCurrentWeek) setSemOffset(o => o + 1) }}
          disabled={isCurrentWeek}
          style={{ background: 'none', border: 'none', cursor: isCurrentWeek ? 'default' : 'pointer', padding: '0.25rem', color: isCurrentWeek ? 'var(--color-bordure)' : 'var(--color-ydem-dark)', display: 'flex' }}>
          <ChevronRight size={22} />
        </button>
      </div>

      {/* Badge anomalies */}
      {totalAnomalies > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fef3c7', borderRadius: '0.65rem', padding: '0.6rem 0.85rem', marginBottom: '1rem' }}>
          <AlertTriangle size={16} color="#d97706" />
          <span style={{ fontSize: '0.82rem', color: '#92400e', fontWeight: 600 }}>
            {totalAnomalies} anomalie{totalAnomalies > 1 ? 's' : ''} cette semaine — visible sur le PDF
          </span>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '3rem' }}>
          <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>

          {/* Permanents YDEM */}
          {permanents.length > 0 && (
            <CarteGroupe
              titre="Permanents YDEM"
              email={null}
              couleur="#1e7aad"
              users={permanents}
              jours={jours}
              entriesParUser={entriesParUser}
              onPrint={() => ouvrirPDF(permanents, 'Permanents YDEM', null)}
            />
          )}

          {/* Agences intérim */}
          {agencesActives.map(ag => {
            const groupe = parAgence.get(ag.id) ?? []
            return (
              <CarteGroupe
                key={ag.id}
                titre={ag.name}
                email={ag.contact_email}
                couleur="#7c3aed"
                users={groupe}
                jours={jours}
                entriesParUser={entriesParUser}
                onPrint={() => ouvrirPDF(groupe, ag.name, ag.contact_email)}
              />
            )
          })}

          {users.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--color-texte-doux)' }}>
              <AlertCircle size={28} style={{ margin: '0 auto 0.5rem', display: 'block', opacity: 0.3 }} />
              <p style={{ margin: 0 }}>Aucun membre d'équipe trouvé.</p>
            </div>
          )}
        </div>
      )}

      <style>{`@keyframes spin { from { transform:rotate(0deg); } to { transform:rotate(360deg); } }`}</style>
      </div>{/* fin scroll */}
    </div>
  )
}

/* ─── Carte groupe (vue écran) ─────────────────────────────── */

function CarteGroupe({
  titre, email, couleur, users, jours, entriesParUser, onPrint,
}: {
  titre: string
  email: string | null
  couleur: string
  users: User[]
  jours: Date[]
  entriesParUser: Map<string, Map<string, TimeEntry>>
  onPrint: () => void
}) {
  const [ouvert, setOuvert] = useState(false)

  const total = users.reduce((s, u) => {
    const map = entriesParUser.get(u.id)
    if (!map) return s
    for (const e of map.values()) s += calcH(e) ?? 0
    return s
  }, 0)

  const nbAnomalies = [...entriesParUser.entries()]
    .filter(([uid]) => users.some(u => u.id === uid))
    .flatMap(([, map]) => [...map.values()])
    .filter(e => e.source === 'manuelle' || e.corrected_at).length

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      {/* En-tête groupe — toujours visible */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.9rem 1rem', borderLeft: `4px solid ${couleur}` }}>
        <div style={{ flex: 1 }}>
          <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{titre}</p>
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-texte-doux)' }}>
            {users.length} personne{users.length > 1 ? 's' : ''}
            {email && ` · ${email}`}
            {nbAnomalies > 0 && (
              <span style={{ color: '#d97706', fontWeight: 700 }}> · {nbAnomalies} anomalie{nbAnomalies > 1 ? 's' : ''}</span>
            )}
          </p>
        </div>
        <div style={{ textAlign: 'right', marginRight: '0.5rem' }}>
          <p style={{ margin: 0, fontWeight: 800, fontSize: '1.3rem', color: couleur }}>{total > 0 ? fmtH(total) : '—'}</p>
          <p style={{ margin: 0, fontSize: '0.68rem', color: 'var(--color-texte-doux)' }}>cette semaine</p>
        </div>
        <button onClick={onPrint}
          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', padding: '0.5rem 0.85rem', background: couleur, color: '#fff', border: 'none', borderRadius: '0.5rem', cursor: 'pointer', fontWeight: 700, fontSize: '0.8rem', whiteSpace: 'nowrap', flexShrink: 0 }}>
          <Printer size={14} /> PDF
        </button>
      </div>

      {/* Bouton déplier le détail */}
      <button
        onClick={() => setOuvert(v => !v)}
        style={{ width: '100%', padding: '0.45rem', background: 'var(--color-fond)', border: 'none', borderTop: '1px solid var(--color-bordure)', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-texte-doux)' }}
      >
        {ouvert ? '▲ Masquer le détail' : '▼ Voir le détail'}
      </button>

      {/* Tableau détaillé (déplié) */}
      {ouvert && (
        <div style={{ padding: '0.75rem 1rem 1rem', borderTop: '1px solid var(--color-bordure)' }}>
          {/* En-tête colonnes */}
          <div style={{ display: 'grid', gridTemplateColumns: '8rem repeat(7, 1fr)', gap: '0', marginBottom: '0.4rem' }}>
            <div />
            {jours.map((j, i) => (
              <div key={i} style={{ textAlign: 'center', fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-texte-doux)', lineHeight: 1.2 }}>
                {JOURS_COURTS[i]}<br />
                <span style={{ fontWeight: 400 }}>{labelDateCourt(j)}</span>
              </div>
            ))}
          </div>

          {/* Lignes par personne */}
          {users.map(u => {
            const map       = entriesParUser.get(u.id)
            const totalU    = map ? [...map.values()].reduce((s, e) => s + (calcH(e) ?? 0), 0) : 0
            return (
              <div key={u.id} style={{ display: 'grid', gridTemplateColumns: '8rem repeat(7, 1fr)', gap: '0', marginBottom: '0.3rem', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', paddingRight: '0.5rem' }}>
                  <div style={{ width: '1.6rem', height: '1.6rem', borderRadius: '50%', background: `${couleur}22`, color: couleur, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.6rem', fontWeight: 700, flexShrink: 0 }}>
                    {u.initials}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.name}</p>
                    <p style={{ margin: 0, fontSize: '0.65rem', color: couleur, fontWeight: 700 }}>{totalU > 0 ? fmtH(totalU) : '—'}</p>
                  </div>
                </div>
                {jours.map((j, i) => {
                  const e      = map?.get(dateStr(j))
                  const h      = e ? calcH(e) : null
                  const anomal = e && (e.source === 'manuelle' || e.corrected_at)
                  return (
                    <div key={i} style={{ textAlign: 'center', padding: '0.2rem', background: anomal ? '#fffbeb' : 'transparent', borderRadius: '0.3rem', border: anomal ? '1px solid #fde68a' : '1px solid transparent' }}>
                      {e ? (
                        <>
                          <p style={{ margin: 0, fontSize: '0.65rem', color: 'var(--color-texte-doux)', lineHeight: 1.2 }}>
                            {fmt5(e.clock_in)}<br />{fmt5(e.clock_out)}
                          </p>
                          <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 700, color: h !== null ? 'var(--color-texte)' : 'var(--color-texte-doux)' }}>
                            {h !== null ? fmtH(h) : '…'}
                          </p>
                          {anomal && <p style={{ margin: 0, fontSize: '0.6rem', color: '#d97706', fontWeight: 700 }}>{e.corrected_at ? 'COR' : 'MAN'}</p>}
                        </>
                      ) : (
                        <p style={{ margin: 0, fontSize: '0.7rem', color: '#cbd5e1' }}>—</p>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
