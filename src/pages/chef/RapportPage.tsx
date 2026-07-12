import { useState, useEffect } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { OPERATION_LABELS, type OperationType } from '@/types'
import type { Operation, Worksite } from '@/types'
import {
  FileText, Plus, Lock, Loader, ChevronLeft,
  ChevronRight, Download, ClipboardList, CalendarDays,
} from 'lucide-react'
import PinModal from '@/components/PinModal'
import logoYdem from '@/assets/logo-ydem.png'

/* ── Types ─────────────────────────────────────────────────── */

interface ReportRecord {
  id: string
  worksite_id: string
  kind: 'avancement' | 'fin' | 'suivi'
  date: string
  content: Record<string, unknown>
  validated_by: string | null
  validated_at: string | null
  locked: boolean
}

interface SuiviEditState {
  opComments:          Record<string, string>
  photoEnabled:        Record<string, boolean[]>
  includeReserves:     boolean
  includeSignalements: boolean
  includeTolerie:      boolean
  globalComment:       string
}

/* ── Constantes ─────────────────────────────────────────────── */

const LEVEL_CFG: Record<number, { label: string; color: string; bg: string; icon: string }> = {
  1: { label: 'Information',      color: '#1e7aad', bg: '#e8f4fc', icon: 'ℹ️' },
  2: { label: 'Blocage chantier', color: '#b45309', bg: '#fff7ed', icon: '⚠️' },
  3: { label: 'Urgence sécurité', color: '#dc2626', bg: '#fee2e2', icon: '🚨' },
}

const REQUEST_KIND_LABELS: Record<string, string> = {
  info:     'Information',
  materiel: 'Besoin matériel',
  panne:    'Panne équipement',
  securite: 'Sécurité',
}

const SEVERITY_CFG: Record<string, { label: string; color: string; bg: string }> = {
  faible:   { label: 'Faible',   color: '#1e7aad', bg: '#e8f4fc' },
  moyenne:  { label: 'Moyenne',  color: '#b45309', bg: '#fff7ed' },
  critique: { label: 'Critique', color: '#dc2626', bg: '#fee2e2' },
}

/* ── Helpers ────────────────────────────────────────────────── */

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function fmtShort(iso: string) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}

function computeHours(entries: any[]): number {
  let total = 0
  for (const e of entries) {
    if (!e.clock_in || !e.clock_out) continue
    const [iH, iM] = (e.clock_in as string).split(':').map(Number)
    const [oH, oM] = (e.clock_out as string).split(':').map(Number)
    if (isNaN(iH) || isNaN(oH)) continue
    total += Math.max(0, (oH * 60 + oM - iH * 60 - iM - (e.pause_min ?? 0)) / 60)
  }
  return total
}

/* ── buildContent (avancement / fin) ───────────────────────── */

async function buildContent(worksite: any, operations: Operation[]) {
  const opIds = operations.map(o => o.id)
  const [{ data: allEntries }, { data: photos }, { data: measurements }] = await Promise.all([
    supabase.from('timeentries').select('user_id,operation_id,clock_in,clock_out,pause_min,source,corrected_at,validated_at').eq('worksite_id', worksite.id),
    supabase.from('photos').select('id,operation_id,type,url,taken_at').eq('worksite_id', worksite.id).order('taken_at'),
    opIds.length > 0
      ? supabase.from('measurements').select('operation_id,kind,value,unit,photo_url,at').in('operation_id', opIds).order('at')
      : Promise.resolve({ data: [] }),
  ])

  /* Calcul des dates estimées pour les opérations restantes */
  let cursor = toWorkingDay(new Date())
  const estimatedDates: Record<string, { start: string; end: string }> = {}
  operations.filter(o => o.status !== 'terminee').forEach(op => {
    const days     = op.planned_days ?? 0
    const isActive = op.status === 'en_cours'
    let displayDays = days
    if (isActive && (op as any).started_at && days > 0) {
      const elapsed = countWorkingDaysElapsed(new Date((op as any).started_at))
      displayDays   = Math.max(1, days - elapsed)
    }
    const start = new Date(cursor)
    const end   = displayDays > 0 ? addWorkingDays(cursor, displayDays) : new Date(cursor)
    if (displayDays > 0) cursor = new Date(end)
    estimatedDates[op.id] = { start: start.toISOString().split('T')[0], end: end.toISOString().split('T')[0] }
  })

  const opsContent = operations.map(op => {
    const opEntries = (allEntries ?? []).filter((e: any) => e.operation_id === op.id)
    const actualH   = Math.round(computeHours(opEntries) * 10) / 10
    const plannedH  = op.planned_hours ?? null
    const plannedD  = op.planned_days  ?? null
    const pctTemps  = plannedH && plannedH > 0 ? Math.min(Math.round((actualH / plannedH) * 100), 999) : null
    const opPhotos   = (photos ?? []).filter((p: any) => p.operation_id === op.id).slice(0, 3).map((p: any) => ({ url: p.url, type: p.type }))
    const opMesures   = (measurements ?? []).filter((m: any) => m.operation_id === op.id)
    const condMesures = opMesures.filter((m: any) => !m.kind.startsWith('positector'))
    const positectorPdfs = opMesures.filter((m: any) => m.kind.startsWith('positector') && m.photo_url)
    const conditions = condMesures.length > 0
      ? Object.fromEntries(condMesures.map((m: any) => [m.kind, { value: m.value, unit: m.unit, at: m.at }]))
      : null
    const est        = estimatedDates[op.id]
    return {
      type: op.type, label: opLabel(op), status: op.status,
      planned_h: plannedH, planned_d: plannedD,
      initial_h: op.initial_planned_hours ?? null, initial_d: op.initial_planned_days ?? null,
      actual_h: actualH, pct_temps: pctTemps, photos: opPhotos, conditions,
      positector_pdfs: positectorPdfs.map((m: any) => ({ kind: m.kind, url: m.photo_url, at: m.at })),
      started_at:      (op as any).started_at   ?? null,
      validated_at:    (op as any).validated_at  ?? null,
      estimated_start: est?.start ?? null,
      estimated_end:   est?.end   ?? null,
    }
  })

  const totalPrevuH   = operations.reduce((s, o) => s + (o.planned_hours ?? 0), 0)
  const totalPrevuD   = operations.reduce((s, o) => s + (o.planned_days  ?? 0), 0)
  const totalRealH    = Math.round(computeHours(allEntries ?? []) * 10) / 10
  const joursRestants = operations.filter(o => o.status !== 'terminee').reduce((s, o) => s + (o.planned_days ?? 0), 0)
  const pctGlobal     = totalPrevuH > 0 ? Math.min(Math.round((totalRealH / totalPrevuH) * 100), 100) : null

  return {
    date: new Date().toISOString().split('T')[0],
    worksite: { name: worksite.name, client: worksite.client, location: worksite.location, paint_system: worksite.paint_system, paint_spec: worksite.paint_spec, coats: worksite.coats },
    avancement: {
      pct_global: pctGlobal,
      heures_prevues: Math.round(totalPrevuH * 10) / 10,
      heures_realisees: totalRealH,
      jours_prevus: totalPrevuD,
      jours_restants: joursRestants,
      ops_terminees: operations.filter(o => o.status === 'terminee').length,
      ops_en_cours:  operations.filter(o => o.status === 'en_cours').length,
      ops_a_venir:   operations.filter(o => o.status === 'a_venir').length,
      ops_total: operations.length,
    },
    operations: opsContent,
  }
}

/* ── buildSuiviContent (PDF direct, pas de stockage DB) ─────── */

async function buildSuiviContent(worksite: any, operations: Operation[]) {
  const [
    { data: allEntries },
    { data: photos },
    { data: requests },
    { data: reserves },
  ] = await Promise.all([
    supabase.from('timeentries').select('user_id,operation_id,clock_in,clock_out,pause_min,source,corrected_at,validated_at').eq('worksite_id', worksite.id),
    supabase.from('photos').select('id,operation_id,type,url,taken_at,legende,visible_client').eq('worksite_id', worksite.id).order('taken_at'),
    supabase.from('requests').select('*').eq('worksite_id', worksite.id).order('at'),
    supabase.from('reserves').select('*').eq('worksite_id', worksite.id).order('created_at'),
  ])

  const opsContent = operations.map(op => {
    const opEntries = (allEntries ?? []).filter((e: any) => e.operation_id === op.id)
    const actualH   = Math.round(computeHours(opEntries) * 10) / 10
    const plannedH  = op.planned_hours ?? null
    const plannedD  = op.planned_days  ?? null
    const pctTemps  = plannedH && plannedH > 0 ? Math.min(Math.round((actualH / plannedH) * 100), 999) : null
    const opPhotos  = (photos ?? []).filter((p: any) => p.operation_id === op.id).map((p: any) => ({ url: p.url, type: p.type, taken_at: p.taken_at }))
    return {
      type: op.type, label: op.custom_label ?? OPERATION_LABELS[op.type as OperationType] ?? op.type, status: op.status,
      planned_h: plannedH, planned_d: plannedD, initial_h: op.initial_planned_hours ?? null, initial_d: op.initial_planned_days ?? null,
      actual_h: actualH, pct_temps: pctTemps,
      started_at: op.started_at, validated_at: op.validated_at,
      photos: opPhotos,
    }
  })

  const totalPrevuH   = operations.reduce((s, o) => s + (o.planned_hours ?? 0), 0)
  const totalPrevuD   = operations.reduce((s, o) => s + (o.planned_days  ?? 0), 0)
  const totalRealH    = Math.round(computeHours(allEntries ?? []) * 10) / 10
  const joursRestants = operations.filter(o => o.status !== 'terminee').reduce((s, o) => s + (o.planned_days ?? 0), 0)
  const pctGlobal     = totalPrevuH > 0 ? Math.min(Math.round((totalRealH / totalPrevuH) * 100), 100) : null

  return {
    date: new Date().toISOString().split('T')[0],
    worksite: { name: worksite.name, client: worksite.client, location: worksite.location, paint_system: worksite.paint_system, paint_spec: worksite.paint_spec, coats: worksite.coats },
    avancement: {
      pct_global: pctGlobal,
      heures_prevues: Math.round(totalPrevuH * 10) / 10,
      heures_realisees: totalRealH,
      jours_prevus: totalPrevuD,
      jours_restants: joursRestants,
      ops_terminees: operations.filter(o => o.status === 'terminee').length,
      ops_en_cours:  operations.filter(o => o.status === 'en_cours').length,
      ops_a_venir:   operations.filter(o => o.status === 'a_venir').length,
      ops_total: operations.length,
    },
    operations: opsContent,
    signalements: (requests ?? []).map((r: any) => ({ level: r.level, kind: r.kind, article: r.article, qty: r.qty, description: r.description, at: r.at, handled: r.handled })),
    tolerie: (photos ?? []).filter((p: any) => ['tolerie_avant', 'tolerie_apres'].includes(p.type)).map((p: any) => ({ url: p.url, type: p.type, taken_at: p.taken_at, comment: p.comment ?? null })),
    reserves: (reserves ?? []).map((r: any) => ({ title: r.title, photo_url: r.photo_url, severity: r.severity, status: r.status, created_at: r.created_at, resolved_at: r.resolved_at })),
  }
}

/* ── Libellés lisibles des types de photo ───────────────────── */

const PHOTO_TYPE_LABELS: Record<string, string> = {
  avant_sablage:    'Avant sablage',
  sablage_surface:  'Surface sablée',
  sablage_rugosite: 'Rugosité mesurée',
  detail_sablage:   'Détail sablage',
  peinture_prep:    'Préparation zone',
  peinture_wft:     'Épaisseur WFT',
  peinture_zone:    'Zone peinte',
  peinture_lot:     'Lot de peinture',
  tolerie_avant:    'Tôlerie avant chaudronnerie',
  tolerie_apres:    'Tôlerie après chaudronnerie',
  repli_dft:        'Épaisseur DFT',
  repli_zone:       'Zone livrée',
}

function photoLabel(type: string): string {
  return PHOTO_TYPE_LABELS[type] ?? type.replace(/_/g, ' ')
}

function fmtPhotoDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
}

/* Affiche une valeur numérique ou '—' si null/undefined/NaN */
function safeN(val: any): string {
  const n = Number(val)
  return Number.isFinite(n) ? String(n) : '—'
}

/* ── Conversion batch d'images URL → base64 ─────────────────── */

async function fetchImagesAsBase64(urls: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(urls.filter(Boolean))]
  const map = new Map<string, string>()
  await Promise.allSettled(unique.map(async url => {
    try {
      const resp = await fetch(url)
      const blob = await resp.blob()
      const b64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(blob)
      })
      map.set(url, b64)
    } catch { /* image ignorée si inaccessible */ }
  }))
  return map
}

/* ── Logo en base64 (fetché une fois) ───────────────────────── */

async function getLogoDataUrl(): Promise<string> {
  try {
    const resp = await fetch(logoYdem)
    const blob = await resp.blob()
    return await new Promise<string>(resolve => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result as string)
      reader.readAsDataURL(blob)
    })
  } catch {
    return ''
  }
}

/* ── CSS commun aux deux PDF ─────────────────────────────────── */

const PDF_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{
  font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;
  font-size:9.5pt;color:#1e293b;background:#fff;
  padding:16mm 18mm 14mm;
  -webkit-print-color-adjust:exact;print-color-adjust:exact
}
/* Header */
.doc-hdr{
  display:flex;justify-content:space-between;align-items:flex-end;
  padding-bottom:9pt;margin-bottom:14pt;
  border-bottom:1.5pt solid #1e293b
}
.doc-logo{height:34pt;width:auto;display:block}
.doc-hdr-r{text-align:right}
.doc-type{font-size:10.5pt;font-weight:700;color:#1e293b;letter-spacing:-.2pt}
.doc-date{font-size:8pt;color:#64748b;margin-top:3pt}
/* Info grid */
.info{width:100%;border-collapse:collapse;margin-bottom:14pt}
.info td{padding:6pt 9pt;border:0.5pt solid #e2e8f0;font-size:9pt}
.info .lbl{font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;display:block;margin-bottom:2pt}
.info .val{font-weight:600;color:#1e293b}
/* Section title */
.stl{font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.12em;color:#64748b;margin:14pt 0 6pt;padding-bottom:4pt;border-bottom:.5pt solid #e2e8f0}
/* Progress */
.pct{font-size:26pt;font-weight:800;color:#1e293b;line-height:1}
.pct-u{font-size:14pt;font-weight:700;color:#3FA0D6}
.pct-cap{font-size:8pt;color:#64748b;margin-left:8pt}
.bar-bg{height:5pt;background:#e2e8f0;overflow:hidden;margin:5pt 0 7pt}
.bar-fill{height:100%;background:#3FA0D6}
.bar-alert{background:#dc2626}
.pct-stats{font-size:8pt;color:#64748b;margin-bottom:12pt;line-height:1.7}
.pct-stats strong{color:#1e293b;font-weight:600}
/* Ops table */
.ops{width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:14pt}
.ops thead tr{border-bottom:1.5pt solid #1e293b}
.ops th{padding:5pt 7pt;font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.09em;color:#64748b;text-align:left;white-space:nowrap}
.ops th.c,.ops td.c{text-align:center}
.ops td{padding:6.5pt 7pt;border-bottom:.5pt solid #f1f5f9;vertical-align:middle}
.ops tbody tr:last-child td{border-bottom:none}
/* Status */
.st{display:inline-flex;align-items:center;gap:4pt;white-space:nowrap;font-size:8.5pt}
.dot{display:inline-block;width:6pt;height:6pt;border-radius:50%;flex-shrink:0}
.done .dot{background:#22c55e}.done{color:#15803d}
.active .dot{background:#2563eb}.active{color:#1d4ed8}
.pending .dot{background:#cbd5e1}.pending{color:#94a3b8}
/* Mini bar */
.mb{display:inline-flex;align-items:center;gap:5pt}
.mb-bg{width:40pt;height:3.5pt;background:#e2e8f0;overflow:hidden;display:inline-block}
.mb-fill{height:100%;background:#3FA0D6}
/* Photos */
.photo-grid{display:flex;flex-wrap:wrap;gap:8pt;margin-top:6pt}
.photo-item{width:90pt}
.photo-item img{width:90pt;height:90pt;object-fit:cover;display:block;border:.5pt solid #e2e8f0}
.photo-cap{font-size:6.5pt;color:#64748b;overflow:hidden;max-width:90pt;margin-top:3pt;line-height:1.4}
/* Signalements */
.sig{width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:12pt}
.sig thead tr{border-bottom:1.5pt solid #1e293b}
.sig th{padding:5pt 7pt;font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.09em;color:#64748b;text-align:left}
.sig td{padding:6pt 7pt;border-bottom:.5pt solid #f1f5f9;vertical-align:top}
.sig tbody tr:last-child td{border-bottom:none}
.level-badge{display:inline-block;padding:1.5pt 5pt;font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.05em;border:0.5pt solid currentColor}
/* Réserves */
.res{display:flex;align-items:flex-start;gap:9pt;margin-bottom:7pt;padding:7pt 0;border-bottom:.5pt solid #f1f5f9}
.res:last-child{border-bottom:none}
.res img{width:46pt;height:46pt;object-fit:cover;flex-shrink:0;border:.5pt solid #e2e8f0}
.sev-badge{display:inline-block;padding:1.5pt 5pt;font-size:6.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.05em;border:0.5pt solid currentColor;margin-right:8pt}
/* Validation */
.val-block{margin-top:16pt;text-align:right}
.val-stamp{display:inline-block;padding:5pt 13pt;font-size:7pt;font-weight:700;text-transform:uppercase;letter-spacing:.1em}
.val-ok{border:1pt solid #22c55e;color:#15803d}
.val-draft{border:1pt dashed #94a3b8;color:#94a3b8}
/* Footer */
.doc-ftr{margin-top:18pt;padding-top:6pt;border-top:.5pt solid #e2e8f0;display:flex;justify-content:space-between;font-size:7pt;color:#94a3b8}
/* Clause */
.clause{margin-top:14pt;padding:8pt 11pt;border:.5pt solid #e2e8f0;font-size:7.5pt;color:#64748b;line-height:1.5}
.clause strong{color:#1e293b}
@page{size:A4;margin:0}
@media print{body{padding:11mm 13mm 9mm}}
`

/* ── exportPDF (avancement / fin) ──────────────────────────── */

async function exportPDF(report: ReportRecord) {
  const win = window.open('about:blank', '_blank', 'width=860,height=700')
  if (!win) { alert('Autorise les pop-ups pour exporter le PDF.'); return }
  const logo = await getLogoDataUrl()
  const c    = report.content as any
  const av   = c.avancement ?? {}

  const allPhotoUrls = (c.operations ?? []).flatMap((op: any) => (op.photos ?? []).map((p: any) => p.url))
  const imgMap = await fetchImagesAsBase64(allPhotoUrls)

  const pctGlobal  = Number.isFinite(Number(av.pct_global)) ? Number(av.pct_global) : null
  const barW       = Math.min(pctGlobal ?? 0, 100)
  const isLocked   = report.locked && !!report.validated_at
  const docType    = report.kind === 'fin' ? 'Rapport de fin de chantier' : "Rapport d'avancement"
  const sys = c.worksite?.paint_system
    ? `${c.worksite.paint_system}${c.worksite.coats ? ` — ${c.worksite.coats} couche${c.worksite.coats > 1 ? 's' : ''}` : ''}` : '—'

  const opRows = (c.operations ?? []).map((op: any, i: number) => {
    const num  = String(i + 1).padStart(2, '0')
    const done = op.status === 'terminee', actif = op.status === 'en_cours'
    const stCls  = done ? 'done' : actif ? 'active' : 'pending'
    const stTxt  = done ? 'Terminé' : actif ? 'En cours' : 'À venir'
    const actualH  = Number.isFinite(Number(op.actual_h))  ? Number(op.actual_h)  : 0
    const pctTemps = Number.isFinite(Number(op.pct_temps)) ? Number(op.pct_temps) : null
    const pctW     = Math.min(pctTemps ?? 0, 100)
    const realH    = actualH > 0 ? `${actualH} h` : '—'
    const hasInitH = op.initial_h != null && op.initial_h !== op.planned_h
    const hasInitD = op.initial_d != null && op.initial_d !== op.planned_d
    const dureeH = op.planned_h ? `${op.planned_h} h${hasInitH ? ` <span style="color:#94a3b8;font-size:7pt">(init. ${op.initial_h} h)</span>` : ''}` : null
    const dureeD = op.planned_d ? `${op.planned_d} j${hasInitD ? ` <span style="color:#94a3b8;font-size:7pt">(init. ${op.initial_d} j)</span>` : ''}` : null
    const duree  = [dureeD, dureeH].filter(Boolean).join(' / ') || '—'
    const pctHtml  = pctTemps != null && op.status !== 'a_venir'
      ? `<span class="mb"><span class="mb-bg"><span class="mb-fill" style="width:${pctW}%"></span></span> <strong>${pctTemps} %</strong></span>`
      : '—'
    const photos = (op.photos ?? []).filter((p: any) => p.url).slice(0, 4)
    const photoRow = photos.length > 0
      ? `<tr><td></td><td colspan="5" style="padding:0 7pt 8pt"><div class="photo-grid">${photos.map((p: any) => {
          const src = imgMap.get(p.url) || p.url
          return `<div class="photo-item"><img src="${src}"><div class="photo-cap">${photoLabel(p.type ?? '')}</div></div>`
        }).join('')}</div></td></tr>`
      : ''
    return `<tr>
      <td style="color:#94a3b8;font-size:7pt;font-weight:600;width:16pt">${num}</td>
      <td style="font-weight:500">${op.label}</td>
      <td class="c"><span class="st ${stCls}"><span class="dot"></span>${stTxt}</span></td>
      <td class="c" style="color:#64748b;font-size:8.5pt">${duree}</td>
      <td class="c" style="font-weight:600;color:${done ? '#15803d' : actif ? '#1d4ed8' : '#1e293b'}">${realH}</td>
      <td class="c">${pctHtml}</td>
    </tr>${photoRow}`
  }).join('')

  const hPrev = safeN(av.heures_prevues)
  const hReal = safeN(av.heures_realisees)

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>${docType} — ${c.worksite?.name ?? ''}</title>
<style>${PDF_CSS}</style></head><body>

<div class="doc-hdr">
  ${logo ? `<img class="doc-logo" src="${logo}" alt="Ydem">` : '<span style="font-size:18pt;font-style:italic;font-weight:900;color:#3FA0D6">Ydem</span>'}
  <div class="doc-hdr-r">
    <div class="doc-type">${docType}</div>
    <div class="doc-date">${fmtDate(report.date)}</div>
  </div>
</div>

<table class="info">
  <tr>
    <td style="width:50%"><span class="lbl">Chantier</span><span class="val">${c.worksite?.name ?? '—'}</span></td>
    <td><span class="lbl">Client</span><span class="val">${c.worksite?.client ?? '—'}</span></td>
  </tr>
  <tr>
    <td><span class="lbl">Lieu</span><span class="val">${c.worksite?.location ?? '—'}</span></td>
    <td><span class="lbl">Système de peinture</span><span class="val">${sys}</span></td>
  </tr>
  ${c.worksite?.paint_spec ? `<tr><td colspan="2"><span class="lbl">Spécifications techniques</span><span class="val" style="font-weight:400;font-size:8.5pt">${c.worksite.paint_spec}</span></td></tr>` : ''}
</table>

<div class="stl">Avancement global</div>
<div>
  ${pctGlobal != null
    ? `<span class="pct">${pctGlobal}</span><span class="pct-u"> %</span><span class="pct-cap">du temps de travail prévu réalisé</span>`
    : `<span style="font-size:9pt;color:#64748b;font-style:italic">Avancement non calculable — heures prévues non renseignées</span>`
  }
</div>
${pctGlobal != null ? `<div class="bar-bg"><div class="bar-fill ${barW > 100 ? 'bar-alert' : ''}" style="width:${barW}%"></div></div>` : ''}
<div class="pct-stats">
  <strong>${hReal} h</strong> réalisées &nbsp;·&nbsp;
  <strong>${hPrev} h</strong> prévues &nbsp;·&nbsp;
  <strong>${av.ops_terminees ?? 0} / ${av.ops_total ?? 0}</strong> étapes terminées
  ${(av.jours_restants ?? 0) > 0 ? `&nbsp;·&nbsp; <strong>${av.jours_restants} jour${av.jours_restants > 1 ? 's' : ''}</strong> restants estimés` : ''}
</div>

<div class="stl">Détail des opérations</div>
<table class="ops">
  <thead><tr>
    <th>#</th><th>Étape</th><th class="c">Statut</th>
    <th class="c">Durée prévue</th><th class="c">Heures réalisées</th><th class="c">Progression</th>
  </tr></thead>
  <tbody>${opRows}</tbody>
</table>

<div class="val-block">
  <span class="val-stamp ${isLocked ? 'val-ok' : 'val-draft'}">
    ${isLocked ? `Validé le ${new Date(report.validated_at!).toLocaleDateString('fr-FR')}` : 'Document préliminaire — non validé'}
  </span>
</div>

<div class="doc-ftr">
  <span>Ydem — Sablage · Peinture anticorrosion</span>
  <span>${c.worksite?.client ?? ''}</span>
  <span>Généré le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
</div>

<script>window.onload=function(){window.print()}</script>
</body></html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  win.location.replace(URL.createObjectURL(blob))
}

/* ── exportSuiviPDF (génère et ouvre directement) ───────────── */

async function exportSuiviPDF(content: any, editState?: SuiviEditState) {
  const win = window.open('about:blank', '_blank', 'width=860,height=750')
  if (!win) { alert('Autorise les pop-ups pour exporter le PDF.'); return }
  const logo = await getLogoDataUrl()
  const c    = content
  const av   = c.avancement ?? {}

  /* Convertir toutes les images en base64 pour éviter les images cassées en popup */
  const allUrls: string[] = [
    ...(c.operations ?? []).flatMap((op: any) => (op.photos ?? []).map((p: any) => p.url)),
    ...(c.reserves ?? []).map((r: any) => r.photo_url),
    ...(c.tolerie ?? []).map((p: any) => p.url),
  ]
  const imgMap = await fetchImagesAsBase64(allUrls)

  const pctGlobal = Number.isFinite(Number(av.pct_global)) ? Number(av.pct_global) : null
  const barW      = Math.min(pctGlobal ?? 0, 100)
  const hPrev     = safeN(av.heures_prevues)
  const hReal     = safeN(av.heures_realisees)
  const sys       = c.worksite?.paint_system
    ? `${c.worksite.paint_system}${c.worksite.coats ? ` — ${c.worksite.coats} couche${c.worksite.coats > 1 ? 's' : ''}` : ''}` : '—'

  const opBlocks = (c.operations ?? []).map((op: any, i: number) => {
    const num     = String(i + 1).padStart(2, '0')
    const done    = op.status === 'terminee', actif = op.status === 'en_cours'
    const stCls   = done ? 'done' : actif ? 'active' : 'pending'
    const stTxt   = done ? 'Terminé' : actif ? 'En cours' : 'À venir'
    const stColor = done ? '#15803d' : actif ? '#1d4ed8' : '#94a3b8'
    const accentColor = done ? '#22c55e' : actif ? '#2563eb' : '#e2e8f0'
    const actualH = Number.isFinite(Number(op.actual_h)) ? Number(op.actual_h) : 0
    const pctTemps = Number.isFinite(Number(op.pct_temps)) ? Number(op.pct_temps) : null
    const hasInitH = op.initial_h != null && op.initial_h !== op.planned_h
    const hasInitD = op.initial_d != null && op.initial_d !== op.planned_d
    const dureeH = op.planned_h ? `${op.planned_h} h${hasInitH ? ` (init. ${op.initial_h} h)` : ''}` : null
    const dureeD = op.planned_d ? `${op.planned_d} j${hasInitD ? ` (init. ${op.initial_d} j)` : ''}` : null
    const duree  = [dureeD ? `${dureeD} prévus` : null, dureeH ? `${dureeH} prévues` : null].filter(Boolean).join(' / ') || ''
    const real    = actualH > 0 ? `${actualH} h réalisées${pctTemps != null ? ` (${pctTemps} % du prévu)` : ''}` : ''
    const periode = op.started_at
      ? `Du ${fmtShort(op.started_at)}${op.validated_at ? ' au ' + fmtShort(op.validated_at) : ' — en cours'}`
      : ''
    const thumbs = (op.photos ?? [])
      .filter((_: any, i: number) => editState?.photoEnabled[op.type] == null || editState.photoEnabled[op.type][i] !== false)
      .filter((p: any) => p.url)
      .map((p: any) => {
        const src  = imgMap.get(p.url) || p.url
        const lbl  = photoLabel(p.type ?? '')
        const date = fmtPhotoDate(p.taken_at ?? null)
        return `<div class="photo-item">
          <img src="${src}" alt="${lbl}">
          <div class="photo-cap"><strong>${lbl}</strong>${date ? `<br>${date}` : ''}</div>
        </div>`
      }).join('')
    const opComment = editState?.opComments[op.type] ?? ''

    const condLabels: Record<string, string> = { temp_air: 'Temp. air', temp_support: 'Temp. support', HR: 'Humidité', point_rosee: 'Point de rosée' }
    const positectorBlock = (op.positector_pdfs ?? []).length > 0
      ? `<div style="margin-top:6pt;padding:5pt 8pt;background:#f0f9ff;border-left:2pt solid #0ea5e9;font-size:7.5pt;color:#0369a1">
          <span style="font-weight:700">Rapport Positector :</span>
          ${(op.positector_pdfs as any[]).map((p: any, i: number) =>
            `<a href="${p.url}" style="display:inline-flex;align-items:center;gap:3pt;margin-left:8pt;color:#0369a1;font-weight:700;text-decoration:underline" target="_blank">
              📄 ${p.kind === 'positector_rugosite' ? 'Rugosité' : 'DFT'} ${i + 1}
            </a>`
          ).join('')}
        </div>`
      : ''

    const condBlock = op.conditions && (op.type === 'sablage' || op.type === 'peinture')
      ? `<div style="margin-top:6pt;padding:5pt 8pt;background:#f0f9ff;border-left:2pt solid #38bdf8;font-size:7.5pt;color:#0369a1;display:flex;flex-wrap:wrap;gap:4pt 12pt">
          <span style="font-weight:700;width:100%">Conditions météo à la validation :</span>
          ${Object.entries(op.conditions as Record<string, any>).map(([k, v]) =>
            `<span>${condLabels[k] ?? k} : <strong>${v.value} ${v.unit}</strong></span>`
          ).join('')}
        </div>`
      : ''

    return `<div style="margin-bottom:13pt;page-break-inside:avoid;border-left:2pt solid ${accentColor};padding-left:10pt">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4pt">
        <div style="display:flex;align-items:center;gap:8pt">
          <span style="font-size:7.5pt;font-weight:700;color:#94a3b8">${num}</span>
          <span style="font-size:10pt;font-weight:600;color:#1e293b">${op.label}</span>
          <span class="st ${stCls}"><span class="dot"></span>${stTxt}</span>
        </div>
        <div style="text-align:right;font-size:8pt;color:#64748b;line-height:1.7">
          ${periode ? `<div>${periode}</div>` : ''}
          ${duree   ? `<div>${duree}</div>` : ''}
          ${real    ? `<div style="font-weight:600;color:${stColor}">${real}</div>` : ''}
        </div>
      </div>
      ${thumbs
        ? `<div class="photo-grid">${thumbs}</div>`
        : `<div style="font-size:7.5pt;color:#94a3b8;font-style:italic;margin-top:3pt">Aucune photo enregistrée pour cette étape.</div>`
      }
      ${condBlock}
      ${positectorBlock}
      ${opComment ? `<div style="margin-top:8pt;padding:7pt 10pt;background:#f8fafc;border-left:2pt solid #94a3b8;font-size:8.5pt;color:#1e293b;line-height:1.6">${opComment.replace(/\n/g, '<br>')}</div>` : ''}
      <div style="border-bottom:.5pt solid #f1f5f9;margin-top:11pt"></div>
    </div>`
  }).join('')

  const allSig = [...(c.signalements ?? [])].sort((a: any, b: any) => b.level - a.level)
  const sigRows = allSig.map((s: any) => {
    const cfg  = LEVEL_CFG[s.level as number] ?? LEVEL_CFG[1]
    const desc = [s.article, s.qty ? `× ${s.qty}` : '', s.description].filter(Boolean).join(' ') || '—'
    return `<tr style="opacity:${s.handled ? '0.5' : '1'}">
      <td style="width:50pt;white-space:nowrap;color:#64748b">${fmtShort(s.at)}</td>
      <td style="width:95pt"><span style="font-size:6.5pt;font-weight:700;text-transform:uppercase;color:${cfg.color}">${cfg.label}</span></td>
      <td style="width:85pt;color:#64748b;font-size:8pt">${REQUEST_KIND_LABELS[s.kind] ?? s.kind}</td>
      <td style="font-size:8.5pt">${desc}</td>
      <td style="text-align:center;width:32pt;font-size:8pt;color:${s.handled ? '#15803d' : '#64748b'};font-weight:${s.handled ? '700' : '400'}">${s.handled ? 'Oui' : '—'}</td>
    </tr>`
  }).join('')

  const hasResCritique = (c.reserves ?? []).some((r: any) => r.severity === 'critique' && r.status !== 'traitee')
  const resBlocks = (c.reserves ?? []).map((r: any, ri: number) => {
    const sev = SEVERITY_CFG[r.severity ?? 'faible']
    const src = r.photo_url ? (imgMap.get(r.photo_url) || r.photo_url) : ''
    return `<div class="res" style="border-left:2pt solid ${sev.color};padding-left:9pt;border-bottom-color:${ri < (c.reserves.length - 1) ? '#f1f5f9' : 'transparent'}">
      ${src ? `<img src="${src}" alt="photo réserve" style="width:60pt;height:60pt;object-fit:cover;flex-shrink:0;border:.5pt solid #e2e8f0">` : ''}
      <div style="flex:1">
        <div style="display:flex;align-items:baseline;gap:8pt;margin-bottom:4pt">
          <span style="font-weight:700;font-size:9.5pt;color:#1e293b">${r.title}</span>
          <span style="font-size:6.5pt;font-weight:700;text-transform:uppercase;color:${sev.color}">${sev.label}</span>
        </div>
        <div style="font-size:8pt;color:#64748b;line-height:1.6">
          Constatée le ${fmtShort(r.created_at)} &nbsp;·&nbsp;
          <span style="font-weight:600;color:${r.status === 'traitee' ? '#15803d' : '#b45309'}">
            ${r.status === 'traitee' ? 'Levée' + (r.resolved_at ? ' le ' + fmtShort(r.resolved_at) : '') : 'Non levée — action requise'}
          </span>
        </div>
      </div>
    </div>`
  }).join('')

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Rapport technique de suivi — ${c.worksite?.name ?? ''}</title>
<style>${PDF_CSS}
.toolbar{position:fixed;top:0;left:0;right:0;z-index:999;background:#1e293b;color:#fff;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;font-family:sans-serif;font-size:13px}
.toolbar span{opacity:.75;font-size:12px}
.toolbar button{background:#3FA0D6;color:#fff;border:none;padding:8px 18px;border-radius:6px;font-size:13px;font-weight:700;cursor:pointer}
.toolbar button:hover{background:#2d8cbf}
@media print{.toolbar{display:none!important}body{padding-top:16mm!important}}
body{padding-top:52px}
</style></head><body>
<div class="toolbar">
  <span>Rapport technique de suivi — ${c.worksite?.name ?? ''}</span>
  <button onclick="window.print()">🖨️ Imprimer / Enregistrer PDF</button>
</div>

<div class="doc-hdr">
  ${logo ? `<img class="doc-logo" src="${logo}" alt="Ydem">` : '<span style="font-size:18pt;font-style:italic;font-weight:900;color:#3FA0D6">Ydem</span>'}
  <div class="doc-hdr-r">
    <div class="doc-type">Rapport technique de suivi de chantier</div>
    <div class="doc-date">${fmtDate(new Date().toISOString())}</div>
  </div>
</div>

<table class="info">
  <tr>
    <td style="width:50%"><span class="lbl">Chantier</span><span class="val">${c.worksite?.name ?? '—'}</span></td>
    <td><span class="lbl">Client</span><span class="val">${c.worksite?.client ?? '—'}</span></td>
  </tr>
  <tr>
    <td><span class="lbl">Lieu</span><span class="val">${c.worksite?.location ?? '—'}</span></td>
    <td><span class="lbl">Système de peinture</span><span class="val">${sys}</span></td>
  </tr>
  ${c.worksite?.paint_spec ? `<tr><td colspan="2"><span class="lbl">Spécifications techniques</span><span class="val" style="font-weight:400;font-size:8.5pt">${c.worksite.paint_spec}</span></td></tr>` : ''}
</table>

<div class="stl">Synthèse d'avancement</div>
<div>
  ${pctGlobal != null
    ? `<span class="pct">${pctGlobal}</span><span class="pct-u"> %</span><span class="pct-cap">du temps de travail prévu réalisé</span>`
    : `<span style="font-size:9pt;color:#64748b;font-style:italic">Avancement non calculable — heures prévues non renseignées</span>`
  }
</div>
${pctGlobal != null ? `<div class="bar-bg"><div class="bar-fill ${barW > 100 ? 'bar-alert' : ''}" style="width:${barW}%"></div></div>` : ''}
<div class="pct-stats">
  <strong>${hReal} h</strong> réalisées &nbsp;·&nbsp;
  <strong>${hPrev} h</strong> prévues &nbsp;·&nbsp;
  <strong>${av.ops_terminees ?? 0} / ${av.ops_total ?? 0}</strong> étapes terminées
  ${(av.jours_restants ?? 0) > 0 ? `&nbsp;·&nbsp; <strong>${av.jours_restants} j</strong> restants estimés` : ''}
</div>

<div class="stl">Déroulement des opérations et photos de chantier</div>
${opBlocks}

${(editState?.includeTolerie !== false) && (c.tolerie ?? []).length > 0 ? (() => {
  const avant = (c.tolerie as any[]).filter((p: any) => p.type === 'tolerie_avant')
  const apres = (c.tolerie as any[]).filter((p: any) => p.type === 'tolerie_apres')
  const renderGroup = (items: any[], title: string) => items.length === 0 ? '' : `
    <div style="margin-bottom:10pt"><div style="font-size:7pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#64748b;margin-bottom:6pt">${title}</div>
    <div class="photo-grid">${items.map((p: any) => {
      const src = imgMap.get(p.url) || p.url
      const date = fmtPhotoDate(p.taken_at ?? null)
      const cap = p.comment ? `${p.comment}${date ? ' — ' + date : ''}` : date
      return `<div class="photo-item"><img src="${src}"><div class="photo-cap">${cap}</div></div>`
    }).join('')}</div></div>`
  return `<div class="stl" style="border-color:#c084fc">Tôlerie — État avant et après chaudronnerie</div>
${renderGroup(avant, 'Avant chaudronnerie')}${renderGroup(apres, 'Après chaudronnerie')}`
})() : ''}

${(editState?.includeSignalements !== false) && allSig.length > 0 ? `
<div class="stl">Signalements — points bloquants et difficultés</div>
<table class="sig">
  <thead><tr>
    <th>Date</th><th>Niveau</th><th>Type</th><th>Description</th><th style="text-align:center">Traité</th>
  </tr></thead>
  <tbody>${sigRows}</tbody>
</table>` : ''}

${(editState?.includeReserves !== false) && (c.reserves ?? []).length > 0 ? `
<div class="stl">Réserves qualité</div>
<p style="font-size:8pt;color:#64748b;margin-bottom:8pt;font-style:italic">
  Les réserves ci-dessous conditionnent la réception définitive.${hasResCritique ? ' Une ou plusieurs réserves critiques sont non levées.' : ''}
</p>
${resBlocks}` : ''}

${editState?.globalComment ? `
<div class="stl">Observations générales</div>
<div style="font-size:9pt;color:#1e293b;line-height:1.75;white-space:pre-line;padding:8pt 11pt;background:#f8fafc;border:.5pt solid #e2e8f0">${editState.globalComment}</div>` : ''}

<div class="clause">
  <strong>Clause de non-garantie Ydem :</strong> Les défauts imputables à la préparation chaudronnière
  (soudures non parachevées, arêtes vives, grattons, zones non reprises) ou à des supports hors
  spécifications ne peuvent être garantis par Ydem si les corrections requises n'ont pas été réalisées
  préalablement à l'application du système de peinture. Les réserves formulées dans ce rapport en attestent.
</div>

<div class="val-block">
  <span class="val-stamp val-draft">Document interne — usage traçabilité et qualité</span>
</div>

<div class="doc-ftr">
  <span>Ydem — Sablage · Peinture anticorrosion</span>
  <span>${c.worksite?.name ?? ''}</span>
  <span>Généré le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
</div>

</body></html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  win.location.replace(URL.createObjectURL(blob))
}

/* ── Rapport après sablage ──────────────────────────────────── */

async function exportSablagePDF(worksite: any, operations: Operation[]) {
  const win = window.open('about:blank', '_blank', 'width=900,height=750')
  if (!win) { alert('Autorise les pop-ups pour exporter le PDF.'); return }
  const sablageOp = operations.find((o: any) => o.type === 'sablage') ?? null

  const [logo, { data: photos }, { data: entries }] = await Promise.all([
    getLogoDataUrl(),
    supabase.from('photos').select('id,operation_id,type,url,taken_at,legende').eq('worksite_id', worksite.id).order('taken_at'),
    sablageOp ? supabase.from('timeentries').select('user_id,operation_id,clock_in,clock_out,pause_min,source,corrected_at').eq('operation_id', sablageOp.id) : Promise.resolve({ data: [] }),
  ])

  const sablageH = sablageOp ? Math.round(computeHours(entries ?? []) * 10) / 10 : 0

  const byType = (types: string[]) => (photos ?? []).filter((p: any) => types.includes(p.type))
  const tolerieAvant  = byType(['tolerie_avant'])
  const tolerieApres  = byType(['tolerie_apres'])
  const avantSablage  = byType(['avant_sablage'])
  const surfaces      = byType(['sablage_surface', 'detail_sablage'])
  const rugosite      = byType(['sablage_rugosite'])

  const allUrls = [...tolerieAvant, ...tolerieApres, ...avantSablage, ...surfaces, ...rugosite].map((p: any) => p.url)
  const imgMap  = await fetchImagesAsBase64(allUrls)

  const CSS_SABLAGE = `${PDF_CSS}
.ph2{display:flex;flex-wrap:wrap;gap:10pt}
.ph2-item{width:calc(50% - 5pt)}
.ph2-item img{width:100%;height:155pt;object-fit:cover;display:block;border:.5pt solid #e2e8f0}
.ph2-cap{font-size:7pt;color:#64748b;margin-top:3pt;line-height:1.4}
.ph1-item{width:100%}
.ph1-item img{width:100%;height:200pt;object-fit:cover;display:block;border:.5pt solid #e2e8f0}
.sec-hdr{margin:14pt 0 8pt;padding-bottom:5pt;border-bottom:1.5pt solid #1e293b;display:flex;justify-content:space-between;align-items:baseline}
.sec-title{font-size:10pt;font-weight:700;color:#1e293b}
.sec-count{font-size:7.5pt;color:#64748b}
.empty{font-size:8.5pt;color:#94a3b8;font-style:italic;margin:6pt 0 12pt}
`

  const renderSection = (title: string, items: any[], wide = false) => {
    const cls = wide ? 'ph1-item' : 'ph2-item'
    const grid = wide ? 'style=""' : 'class="ph2"'
    const thumbs = items.map((p: any) => {
      const src  = imgMap.get(p.url) || p.url
      const date = fmtPhotoDate((p as any).taken_at ?? null)
      const cap  = [(p as any).comment, date].filter(Boolean).join(' — ')
      return `<div class="${cls}"><img src="${src}" alt="${photoLabel(p.type)}"><div class="ph2-cap"><strong>${photoLabel(p.type)}</strong>${cap ? `<br>${cap}` : ''}</div></div>`
    }).join('')
    return `<div class="sec-hdr"><span class="sec-title">${title}</span><span class="sec-count">${items.length} photo${items.length !== 1 ? 's' : ''}</span></div>
${items.length > 0 ? `<div ${grid}>${thumbs}</div>` : '<p class="empty">Aucune photo pour cette section.</p>'}`
  }

  const sys = worksite.paint_system ? `${worksite.paint_system}${worksite.coats ? ` — ${worksite.coats} couche${worksite.coats > 1 ? 's' : ''}` : ''}` : '—'
  const periode = sablageOp
    ? [(sablageOp as any).started_at ? `Début : ${fmtPhotoDate((sablageOp as any).started_at)}` : null, (sablageOp as any).validated_at ? `Fin : ${fmtPhotoDate((sablageOp as any).validated_at)}` : null].filter(Boolean).join(' &nbsp;·&nbsp; ')
    : ''

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Rapport sablage — ${worksite.name ?? ''}</title>
<style>${CSS_SABLAGE}</style></head><body>

<div class="doc-hdr">
  ${logo ? `<img class="doc-logo" src="${logo}" alt="Ydem">` : '<span style="font-size:18pt;font-style:italic;font-weight:900;color:#3FA0D6">Ydem</span>'}
  <div class="doc-hdr-r">
    <div class="doc-type">Rapport de préparation de surface</div>
    <div class="doc-date">${fmtDate(new Date().toISOString())}</div>
  </div>
</div>

<table class="info">
  <tr>
    <td style="width:50%"><span class="lbl">Chantier</span><span class="val">${worksite.name ?? '—'}</span></td>
    <td><span class="lbl">Client</span><span class="val">${worksite.client ?? '—'}</span></td>
  </tr>
  <tr>
    <td><span class="lbl">Lieu</span><span class="val">${worksite.location ?? '—'}</span></td>
    <td><span class="lbl">Système de peinture</span><span class="val">${sys}</span></td>
  </tr>
  ${periode ? `<tr><td colspan="2"><span class="lbl">Opération sablage</span><span class="val">${periode}${sablageH > 0 ? ` &nbsp;·&nbsp; ${sablageH} h` : ''}</span></td></tr>` : ''}
</table>

${renderSection('Tôlerie — État avant chaudronnerie', tolerieAvant)}
${renderSection('Tôlerie — État après chaudronnerie', tolerieApres)}
${renderSection('Préparation surface — Avant sablage', avantSablage)}
${renderSection('Sablage — Surfaces et détails', surfaces)}
${renderSection('Contrôle rugosité', rugosite, true)}

<div class="clause">
  <strong>Clause de non-garantie Ydem :</strong> Les défauts imputables à la préparation chaudronnière
  (soudures non parachevées, arêtes vives, grattons, zones non reprises) ou à des supports hors
  spécifications ne peuvent être garantis par Ydem si les corrections requises n'ont pas été réalisées
  préalablement à l'application du système de peinture.
</div>

<div class="val-block">
  <span class="val-stamp val-draft">Document de traçabilité interne — préparation de surface</span>
</div>

<div class="doc-ftr">
  <span>Ydem — Sablage · Peinture anticorrosion</span>
  <span>${worksite.client ?? ''}</span>
  <span>Généré le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
</div>

<script>window.onload=function(){window.print()}</script>
</body></html>`

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  win.location.replace(URL.createObjectURL(blob))
}

/* ────────────────────────────────────────────────────────────────
   PLANNING — helpers et composant
──────────────────────────────────────────────────────────────── */

const BUFFER_CHEF   = 0.22  // 22 % de marge cachée en mode chef de projet
const CRITICAL_OPS = ['sablage', 'rincage', 'peinture']

const OP_DESCRIPTIONS: Record<string, string> = {
  installation:  'Mise en place des équipements, protections chantier et zone de sécurité.',
  protection:    'Masquage des zones à ne pas traiter, pose des protections.',
  sablage:       'Projection abrasive pour décapage et préparation de la surface.',
  rincage:       'Rinçage ou re-sablage pour éliminer les résidus et poussières.',
  peinture:      'Application du système de peinture selon les spécifications.',
  repli:         'Contrôle final DFT, levée des réserves, démontage et nettoyage.',
}

function addWorkingDays(from: Date, nDays: number): Date {
  if (nDays <= 0) return new Date(from)
  const d = new Date(from)
  let added = 0
  while (added < nDays) {
    d.setDate(d.getDate() + 1)
    const dow = d.getDay()
    if (dow !== 0 && dow !== 6) added++
  }
  return d
}

function toWorkingDay(d: Date): Date {
  const result = new Date(d)
  while (result.getDay() === 0 || result.getDay() === 6) {
    result.setDate(result.getDate() + 1)
  }
  return result
}

function countWorkingDaysElapsed(from: Date): number {
  const start = new Date(from); start.setHours(0, 0, 0, 0)
  const today = new Date();     today.setHours(0, 0, 0, 0)
  let count = 0
  const d = new Date(start)
  while (d <= today) {
    const dow = d.getDay()
    if (dow !== 0 && dow !== 6) count++
    d.setDate(d.getDate() + 1)
  }
  return count
}

function todayISO() { return new Date().toISOString().split('T')[0] }

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function fmtPlan(d: Date): string {
  return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}

function fmtLong(d: Date): string {
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function opLabel(op: Operation): string {
  return (op as any).custom_label ?? OPERATION_LABELS[op.type as keyof typeof OPERATION_LABELS] ?? op.type
}

function opDesc(op: Operation): string {
  return OP_DESCRIPTIONS[op.type] ?? ''
}

/* ── Composant SuiviEditor ──────────────────────────────────── */

function SectionToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer' }}>
      <div
        onClick={() => onChange(!checked)}
        style={{
          width: '42px', height: '24px', borderRadius: '12px', flexShrink: 0,
          background: checked ? 'var(--color-ydem)' : '#e2e8f0',
          position: 'relative', transition: 'background 0.2s', cursor: 'pointer',
        }}
      >
        <div style={{
          position: 'absolute', top: '2px', left: checked ? '20px' : '2px',
          width: '20px', height: '20px', borderRadius: '50%',
          background: '#fff', transition: 'left 0.2s',
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        }} />
      </div>
      <span style={{ fontSize: '0.88rem', fontWeight: 500, color: checked ? 'var(--color-texte)' : 'var(--color-texte-doux)' }}>
        {label}
      </span>
    </label>
  )
}

function SuiviEditor({ content, worksiteId, onBack, onSaved }: { content: any; worksiteId: string; onBack: () => void; onSaved?: (r: ReportRecord) => void }) {
  const [opComments,          setOpComments]          = useState<Record<string, string>>({})
  const [photoEnabled,        setPhotoEnabled]        = useState<Record<string, boolean[]>>(() => {
    const init: Record<string, boolean[]> = {}
    for (const op of (content.operations ?? [])) {
      init[op.type] = (op.photos ?? []).map(() => true)
    }
    return init
  })
  const [includeReserves,     setIncludeReserves]     = useState(true)
  const [includeSignalements, setIncludeSignalements] = useState(true)
  const [includeTolerie,      setIncludeTolerie]      = useState(true)
  const [globalComment,       setGlobalComment]       = useState('')
  const [exporting,           setExporting]           = useState(false)

  function togglePhoto(opType: string, idx: number) {
    setPhotoEnabled(prev => {
      const arr = [...(prev[opType] ?? [])]
      arr[idx] = !arr[idx]
      return { ...prev, [opType]: arr }
    })
  }

  async function handleGenerate() {
    setExporting(true)
    try {
      const today = new Date().toISOString().split('T')[0]
      const { data } = await supabase.from('reports')
        .insert({ worksite_id: worksiteId, kind: 'suivi', date: today, content, locked: false })
        .select().single()
      if (data && onSaved) onSaved(data as ReportRecord)
      await exportSuiviPDF(content, { opComments, photoEnabled, includeReserves, includeSignalements, includeTolerie, globalComment })
    } finally {
      setExporting(false)
    }
  }

  const hasReserves     = (content.reserves     ?? []).length > 0
  const hasSignalements = (content.signalements  ?? []).length > 0
  const hasTolerie      = (content.tolerie       ?? []).length > 0

  return (
    <div style={{ paddingBottom: '3rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '1.25rem' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.35rem 0.1rem', color: 'var(--color-texte-doux)', flexShrink: 0 }}>
          <ChevronLeft size={22} />
        </button>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Rapport technique — édition</h1>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)', lineHeight: 1.45 }}>
            Sélectionne les photos, ajoute des commentaires, puis génère le PDF.
          </p>
        </div>
      </div>

      {/* Operations */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.25rem' }}>
        {(content.operations ?? []).map((op: any, oi: number) => {
          const photos  = op.photos ?? []
          const enabled = photoEnabled[op.type] ?? photos.map(() => true)
          const enabledCount = enabled.filter(Boolean).length
          const done    = op.status === 'terminee', actif = op.status === 'en_cours'
          const stColor = done ? '#15803d' : actif ? '#1d4ed8' : '#94a3b8'
          const borderColor = done ? '#22c55e' : actif ? 'var(--color-ydem)' : '#e2e8f0'
          const stLabel = done ? 'Terminé' : actif ? 'En cours' : 'À venir'

          return (
            <div key={op.type} className="card" style={{ border: `1.5px solid ${borderColor}`, padding: '0.9rem 1rem' }}>
              {/* Op header */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--color-texte-doux)' }}>
                  {String(oi + 1).padStart(2, '0')}
                </span>
                <span style={{ fontWeight: 700, fontSize: '0.95rem', flex: 1 }}>{op.label}</span>
                <span style={{ fontSize: '0.68rem', fontWeight: 700, color: stColor, background: stColor + '18', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                  {stLabel}
                </span>
              </div>

              {/* Photos */}
              {photos.length > 0 ? (
                <div>
                  <p style={{ margin: '0 0 0.5rem', fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Photos — {enabledCount}/{photos.length} sélectionnées
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {photos.map((ph: any, pi: number) => {
                      const on = enabled[pi] !== false
                      return (
                        <button
                          key={pi}
                          onClick={() => togglePhoto(op.type, pi)}
                          style={{
                            position: 'relative', padding: 0,
                            border: `2px solid ${on ? 'var(--color-ydem)' : '#e2e8f0'}`,
                            borderRadius: '6px', overflow: 'visible', cursor: 'pointer',
                            background: 'none', flexShrink: 0, opacity: on ? 1 : 0.4,
                          }}
                        >
                          <div style={{ borderRadius: '4px', overflow: 'hidden' }}>
                            <img src={ph.url} alt={photoLabel(ph.type ?? '')}
                              style={{ width: '76px', height: '76px', objectFit: 'cover', display: 'block' }}
                            />
                            <div style={{ padding: '2px 4px', fontSize: '0.58rem', color: '#64748b', maxWidth: '76px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', background: '#f8fafc', lineHeight: 1.35 }}>
                              {photoLabel(ph.type ?? '')}
                            </div>
                          </div>
                          <div style={{
                            position: 'absolute', top: '-6px', right: '-6px',
                            width: '20px', height: '20px', borderRadius: '50%',
                            background: on ? 'var(--color-ydem)' : '#fff',
                            border: `2px solid ${on ? 'var(--color-ydem)' : '#cbd5e1'}`,
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: '11px', color: '#fff', fontWeight: 700,
                            boxShadow: '0 1px 3px rgba(0,0,0,.15)',
                          }}>
                            {on ? '✓' : ''}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ) : (
                <p style={{ margin: '0 0 0.5rem', fontSize: '0.78rem', color: '#94a3b8', fontStyle: 'italic' }}>
                  Aucune photo pour cette étape.
                </p>
              )}

              {/* Comment */}
              <div style={{ marginTop: '0.8rem' }}>
                <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.3rem' }}>
                  Commentaire (optionnel)
                </label>
                <textarea
                  value={opComments[op.type] ?? ''}
                  onChange={e => setOpComments(prev => ({ ...prev, [op.type]: e.target.value }))}
                  placeholder="Observation sur cette étape…"
                  rows={2}
                  style={{ width: '100%', fontSize: '0.85rem', padding: '0.5rem 0.65rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', background: 'var(--color-fond)', color: 'var(--color-texte)', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Section toggles */}
      {(hasReserves || hasSignalements || hasTolerie) && (
        <div className="card" style={{ padding: '0.9rem 1rem', marginBottom: '1rem' }}>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Sections à inclure dans le PDF
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            {hasTolerie      && <SectionToggle checked={includeTolerie}      onChange={setIncludeTolerie}      label={`Tôlerie (${content.tolerie?.length ?? 0} photos)`} />}
            {hasSignalements && <SectionToggle checked={includeSignalements} onChange={setIncludeSignalements} label={`Signalements (${content.signalements?.length ?? 0})`} />}
            {hasReserves     && <SectionToggle checked={includeReserves}     onChange={setIncludeReserves}     label={`Réserves qualité (${content.reserves?.length ?? 0})`} />}
          </div>
        </div>
      )}

      {/* Global comment */}
      <div className="card" style={{ padding: '0.9rem 1rem', marginBottom: '1.25rem' }}>
        <label style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.4rem' }}>
          Observations générales (optionnel)
        </label>
        <textarea
          value={globalComment}
          onChange={e => setGlobalComment(e.target.value)}
          placeholder="Remarques générales sur le chantier, conditions météo, points d'attention…"
          rows={3}
          style={{ width: '100%', fontSize: '0.85rem', padding: '0.5rem 0.65rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', background: 'var(--color-fond)', color: 'var(--color-texte)', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.5 }}
        />
      </div>

      {/* Generate button */}
      <button onClick={handleGenerate} disabled={exporting} className="btn btn-lg btn-full"
        style={{ background: '#0f4c75', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
        {exporting ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={18} />}
        Générer le PDF
      </button>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

/* ── Composant Planning ─────────────────────────────────────── */

function PlanningView({ operations, worksite, onBack }: { operations: Operation[]; worksite: any; onBack: () => void }) {
  const [mode,          setMode]          = useState<'equipes' | 'chef'>('equipes')
  const [repriseISO,    setRepriseISO]    = useState(todayISO())
  const [useCustomDate, setUseCustomDate] = useState(false)
  const [exporting,     setExporting]     = useState(false)

  const repriseDate = toWorkingDay(parseLocalDate(repriseISO))
  const isToday     = repriseISO === todayISO()

  const doneOps    = operations.filter(o => o.status === 'terminee')
  const pendingOps = operations.filter(o => o.status !== 'terminee')

  /* Construction de la timeline */
  let cursor = new Date(repriseDate)

  const timeline = pendingOps.map(op => {
    const rawDays  = op.planned_days ?? 0
    const isActive = op.status === 'en_cours'

    /* Pour l'op en cours : déduire les jours déjà écoulés depuis started_at */
    let displayDays = rawDays
    let elapsed     = 0
    if (isActive && (op as any).started_at && rawDays > 0) {
      elapsed     = countWorkingDaysElapsed(new Date((op as any).started_at))
      displayDays = Math.max(1, rawDays - elapsed)
    }

    const buffered = mode === 'chef' ? Math.ceil(displayDays * (1 + BUFFER_CHEF)) : displayDays

    const start = new Date(cursor)
    const end   = buffered > 0 ? addWorkingDays(cursor, buffered) : new Date(cursor)
    if (buffered > 0) cursor = new Date(end)

    return { op, rawDays, displayDays, buffered, elapsed, isActive, start, end }
  })

  const finEstimee = timeline.length > 0 ? timeline[timeline.length - 1].end : null
  const totalJours = timeline.reduce((s, t) => s + t.buffered, 0)

  /* ── Gantt helpers ─────────────────────────────────────── */
  const repriseMs  = repriseDate.getTime()
  const finMs      = finEstimee?.getTime() ?? repriseMs
  const totalMs    = Math.max(finMs - repriseMs, 1)
  const pct        = (d: Date) => Math.max(0, Math.min(100, (d.getTime() - repriseMs) / totalMs * 100))
  const nowDate    = new Date()
  const showToday  = finEstimee != null && nowDate >= repriseDate && nowDate <= finEstimee
  const todayPct   = showToday ? pct(nowDate) : null

  const axisLabels: { label: string; p: number }[] = []
  if (finEstimee) {
    const d = new Date(repriseDate)
    while (d < finEstimee) {
      axisLabels.push({ label: d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' }), p: pct(d) })
      d.setDate(d.getDate() + 7)
    }
    axisLabels.push({ label: finEstimee.toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' }), p: 100 })
  }

  /* ── Export PDF du planning ─────────────────────────────── */
  async function handleExportPDF() {
    setExporting(true)
    try {
      const logo         = await getLogoDataUrl()
      const ws           = worksite ?? {}
      const isToday2     = repriseISO === todayISO()
      const repriseLabel = isToday2 ? "Reprise aujourd'hui" : `Reprise le ${fmtPlan(repriseDate)}`

      /* Jalons */
      const milestonesHtml = finEstimee ? `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8pt;margin-bottom:12pt">
          <div style="background:#eff6ff;border:1pt solid #bfdbfe;border-radius:5pt;padding:7pt 8pt">
            <div style="font-size:5.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#1d4ed8;margin-bottom:2pt">Reprise</div>
            <div style="font-size:9pt;font-weight:800;color:#1e3a8a">${fmtPlan(repriseDate)}</div>
          </div>
          <div style="background:#f8fafc;border:1pt solid #e2e8f0;border-radius:5pt;padding:7pt 8pt">
            <div style="font-size:5.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#475569;margin-bottom:2pt">Aujourd'hui</div>
            <div style="font-size:9pt;font-weight:800;color:#0f172a">${fmtPlan(new Date())}</div>
          </div>
          <div style="background:#f0fdf4;border:1pt solid #86efac;border-radius:5pt;padding:7pt 8pt">
            <div style="font-size:5.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#16a34a;margin-bottom:2pt">Fin estimée</div>
            <div style="font-size:9pt;font-weight:800;color:#14532d">${fmtPlan(finEstimee)}</div>
          </div>
        </div>
        <div style="text-align:center;background:#f0fdf4;border:1pt solid #86efac;border-radius:5pt;padding:6pt;margin-bottom:14pt">
          <span style="font-size:13pt;font-weight:900;color:#14532d">${totalJours}</span>
          <span style="font-size:7pt;color:#16a34a;margin-left:4pt">jour${totalJours > 1 ? 's' : ''} ouvré${totalJours > 1 ? 's' : ''} restant${totalJours > 1 ? 's' : ''}</span>
        </div>` : ''

      /* Gantt rows */
      const ganttAxisHtml = finEstimee ? `
        <div style="display:block;position:relative;margin-left:75pt;margin-right:48pt;height:11pt;margin-bottom:3pt">
          ${axisLabels.map(({ label, p }) =>
            `<span style="position:absolute;left:${p.toFixed(1)}%;transform:translateX(-50%);font-size:5pt;color:#94a3b8;white-space:nowrap">${label}</span>`
          ).join('')}
        </div>` : ''

      const ganttRowsHtml = timeline.map(({ op, start, end, isActive }) => {
        const isCrit   = CRITICAL_OPS.includes(op.type)
        const barColor = isCrit ? '#f59e0b' : isActive ? '#3FA0D6' : '#94a3b8'
        const lp       = pct(start).toFixed(1)
        const wp       = Math.max(pct(end) - pct(start), 2).toFixed(1)
        const critDot  = isCrit ? `<span style="font-size:5pt;color:#f59e0b;margin-left:2pt">●</span>` : ''
        const todayLine = todayPct !== null
          ? `<div style="position:absolute;left:${todayPct.toFixed(1)}%;top:-2pt;bottom:-2pt;width:1.5pt;background:#ef4444;border-radius:1pt"></div>` : ''
        return `<div style="display:flex;align-items:center;margin-bottom:4pt">
          <div style="width:75pt;flex-shrink:0;font-size:6.5pt;text-align:right;padding-right:5pt;font-weight:${isActive ? 700 : 500};color:${isActive ? '#1e40af' : '#374151'};line-height:1.2">
            ${opLabel(op).split('/')[0].trim()}${critDot}
          </div>
          <div style="flex:1;position:relative;height:13pt;background:#f1f5f9;border-radius:3pt;overflow:visible">
            <div style="position:absolute;left:${lp}%;width:${wp}%;height:100%;background:${barColor};border-radius:3pt;opacity:${isActive ? 1 : 0.82}"></div>
            ${todayLine}
          </div>
          <div style="width:48pt;flex-shrink:0;font-size:5.5pt;color:#64748b;padding-left:4pt;line-height:1.3">${fmtPlan(end)}</div>
        </div>`
      }).join('')

      /* Gantt legend */
      const ganttLegend = `
        <div style="display:flex;gap:10pt;margin-top:5pt;margin-left:75pt">
          <span style="font-size:5pt;color:#64748b;display:flex;align-items:center;gap:2pt"><span style="width:8pt;height:8pt;background:#3FA0D6;border-radius:2pt;display:inline-block"></span> En cours</span>
          <span style="font-size:5pt;color:#64748b;display:flex;align-items:center;gap:2pt"><span style="width:8pt;height:8pt;background:#f59e0b;border-radius:2pt;display:inline-block"></span> Chemin critique</span>
          <span style="font-size:5pt;color:#64748b;display:flex;align-items:center;gap:2pt"><span style="width:10pt;height:1.5pt;background:#ef4444;display:inline-block"></span> Aujourd'hui</span>
        </div>`

      /* Detail table */
      const doneRows = operations.filter(o => o.status === 'terminee').map((op, i) => `
        <tr>
          <td style="width:16pt;font-size:6.5pt;color:#94a3b8;font-weight:600">${String(i + 1).padStart(2, '0')}</td>
          <td style="font-weight:500">${opLabel(op)}</td>
          <td class="c"><span class="st done"><span class="dot"></span>Terminé</span></td>
          <td class="c">—</td>
        </tr>`).join('')

      const planRows = timeline.map((t, i) => {
        const num    = String(doneOps.length + i + 1).padStart(2, '0')
        const stCls  = t.isActive ? 'active' : 'pending'
        const stTxt  = t.isActive ? 'En cours' : 'À venir'
        const dates  = t.rawDays > 0 ? `${fmtPlan(t.start)} → ${fmtPlan(t.end)}` : '—'
        const crit   = CRITICAL_OPS.includes(t.op.type)
        return `<tr style="${crit ? 'border-left:2.5pt solid #f59e0b' : ''}">
          <td style="width:16pt;font-size:6.5pt;color:#94a3b8;font-weight:600">${num}</td>
          <td style="font-weight:500">${opLabel(t.op)}${crit ? ' <span style="font-size:5.5pt;color:#f59e0b;font-weight:700">●</span>' : ''}</td>
          <td class="c"><span class="st ${stCls}"><span class="dot"></span>${stTxt}</span></td>
          <td class="c" style="font-size:7.5pt;white-space:nowrap">${t.buffered > 0 ? `<strong>${t.buffered}</strong> j<span style="display:block;font-size:6pt;color:#64748b">${dates}</span>` : '—'}</td>
        </tr>`
      }).join('')

      const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Planning — ${ws.name ?? ''}</title>
<style>${PDF_CSS}
.ops td{padding:5pt 6pt}
</style></head><body>

<div class="doc-hdr">
  ${logo ? `<img class="doc-logo" src="${logo}" alt="Ydem">` : '<span style="font-size:18pt;font-style:italic;font-weight:900;color:#3FA0D6">Ydem</span>'}
  <div class="doc-hdr-r">
    <div class="doc-type">Planning de chantier</div>
    <div class="doc-date">${fmtDate(new Date().toISOString().split('T')[0])}</div>
  </div>
</div>

<table class="info">
  <tr>
    <td style="width:50%"><span class="lbl">Chantier</span><span class="val">${ws.name ?? '—'}</span></td>
    <td><span class="lbl">Client</span><span class="val">${ws.client ?? '—'}</span></td>
  </tr>
  <tr>
    <td><span class="lbl">Lieu</span><span class="val">${ws.location ?? '—'}</span></td>
    <td><span class="lbl">Date de reprise</span><span class="val">${repriseLabel}</span></td>
  </tr>
</table>

${milestonesHtml}

${ganttAxisHtml}
${ganttRowsHtml}
${ganttLegend}

<table class="ops" style="margin-top:14pt">
  <thead><tr><th>#</th><th>Étape</th><th class="c">Statut</th><th class="c">Durée · Dates</th></tr></thead>
  <tbody>${doneRows}${planRows}</tbody>
</table>

<div style="margin-top:18pt;padding:8pt 10pt;background:#fafafa;border-top:1pt solid #e2e8f0;border-radius:4pt;font-size:6pt;color:#94a3b8;line-height:1.6">
  <strong style="color:#64748b">Document prévisionnel — Usage interne uniquement.</strong>
  Les durées indiquées sont des estimations basées sur les prévisions initiales et l'avancement actuel. Elles sont susceptibles d'évoluer en fonction des conditions météorologiques, des contraintes techniques ou de tout autre aléa de chantier. Ce planning ne constitue pas un engagement contractuel de la société Ydem.
</div>

<div class="doc-ftr">
  <span>Ydem — Sablage · Peinture anticorrosion</span>
  <span>${ws.client ?? ''}</span>
  <span>Généré le ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
</div>

<script>window.onload=function(){window.print()}</script>
</body></html>`

      const win = window.open('', '_blank', 'width=880,height=720')
      if (!win) { alert('Autorise les pop-ups pour exporter le PDF.'); return }
      win.document.write(html)
      win.document.close()
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={{ paddingBottom: '2rem' }}>

      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: '0.1rem', color: 'var(--color-texte-doux)' }}>
          <ChevronLeft size={22} />
        </button>
        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, flex: 1 }}>Planning chantier</h2>
      </div>

      {/* Contrôles compacts */}
      <div className="card" style={{ marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {([['equipes', '👷 Équipes'], ['chef', '📋 Chef']] as const).map(([key, label]) => (
            <button key={key} onClick={() => setMode(key)} style={{ flex: 1, padding: '0.45rem', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', border: `1.5px solid ${mode === key ? 'var(--color-ydem)' : 'var(--color-bordure)'}`, background: mode === key ? 'var(--color-ydem-light)' : 'transparent', color: mode === key ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)', fontWeight: mode === key ? 700 : 400 }}>
              {label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {([false, true] as const).map(custom => (
            <button key={String(custom)} onClick={() => { setUseCustomDate(custom); if (!custom) setRepriseISO(todayISO()) }} style={{ padding: '0.35rem 0.75rem', borderRadius: '0.5rem', cursor: 'pointer', fontSize: '0.82rem', border: `1.5px solid ${useCustomDate === custom ? 'var(--color-ydem)' : 'var(--color-bordure)'}`, background: useCustomDate === custom ? 'var(--color-ydem-light)' : 'transparent', color: useCustomDate === custom ? 'var(--color-ydem-dark)' : 'var(--color-texte-doux)', fontWeight: useCustomDate === custom ? 700 : 400 }}>
              {custom ? 'Autre date' : "Aujourd'hui"}
            </button>
          ))}
          {useCustomDate && (
            <input type="date" className="input" value={repriseISO} min={todayISO()} onChange={e => setRepriseISO(e.target.value)} style={{ fontSize: '0.85rem', padding: '0.3rem 0.6rem' }} />
          )}
        </div>
      </div>

      {/* JALONS */}
      {finEstimee && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.4rem', marginBottom: '0.5rem' }}>
            {([
              { label: 'Reprise',      val: fmtPlan(repriseDate),  bg: '#eff6ff', border: '#bfdbfe', lbl: '#1d4ed8', val2: '#1e3a8a' },
              { label: "Aujourd'hui",  val: fmtPlan(nowDate),      bg: '#f8fafc', border: '#e2e8f0', lbl: '#64748b', val2: '#0f172a' },
              { label: 'Fin estimée',  val: fmtPlan(finEstimee),   bg: '#f0fdf4', border: '#86efac', lbl: '#16a34a', val2: '#14532d' },
            ] as const).map(({ label, val, bg, border, lbl, val2 }) => (
              <div key={label} style={{ background: bg, border: `1.5px solid ${border}`, borderRadius: '0.65rem', padding: '0.6rem 0.65rem' }}>
                <p style={{ margin: 0, fontSize: '0.6rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: lbl }}>{label}</p>
                <p style={{ margin: '0.2rem 0 0', fontWeight: 800, fontSize: '0.82rem', color: val2, lineHeight: 1.2 }}>{val}</p>
              </div>
            ))}
          </div>
          {totalJours > 0 && (
            <div style={{ textAlign: 'center', padding: '0.55rem', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '0.65rem', marginBottom: '1rem' }}>
              <span style={{ fontSize: '1.5rem', fontWeight: 900, color: '#14532d' }}>{totalJours}</span>
              <span style={{ fontSize: '0.78rem', color: '#16a34a', marginLeft: '0.3rem', fontWeight: 500 }}>
                jour{totalJours > 1 ? 's' : ''} ouvré{totalJours > 1 ? 's' : ''} restant{totalJours > 1 ? 's' : ''}
              </span>
            </div>
          )}
        </>
      )}

      {/* FRISE D'AVANCEMENT */}
      {operations.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem' }}>
          <p style={{ margin: '0 0 0.65rem', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-texte-doux)' }}>
            Avancement des étapes
          </p>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', paddingBottom: '0.25rem' }}>
              {operations.map((op, i) => {
                const isDone = op.status === 'terminee'
                const isAct  = op.status === 'en_cours'
                const isCrit = CRITICAL_OPS.includes(op.type)
                const circleColor = isDone ? '#16a34a' : isAct ? '#3FA0D6' : isCrit ? '#f59e0b' : '#e2e8f0'
                const borderColor = isDone ? '#16a34a' : isAct ? '#3FA0D6' : isCrit ? '#f59e0b' : '#cbd5e1'
                const textColor   = isDone ? '#16a34a' : isAct ? '#3FA0D6' : isCrit ? '#d97706' : '#94a3b8'
                return (
                  <div key={op.id} style={{ display: 'flex', alignItems: 'flex-start' }}>
                    {i > 0 && (
                      <div style={{ width: '1.25rem', height: '2px', background: isDone ? '#16a34a' : '#e2e8f0', marginTop: '12px', flexShrink: 0 }} />
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem' }}>
                      <div style={{ width: '26px', height: '26px', borderRadius: '50%', background: circleColor, border: `2px solid ${borderColor}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: isAct ? '0 0 0 4px rgba(63,160,214,0.18)' : 'none' }}>
                        {isDone
                          ? <span style={{ color: '#fff', fontSize: '0.72rem', fontWeight: 900 }}>✓</span>
                          : isAct
                          ? <span style={{ color: '#fff', width: '8px', height: '8px', borderRadius: '50%', background: '#fff', display: 'block' }} />
                          : <span style={{ fontSize: '0.55rem', color: '#94a3b8', fontWeight: 700 }}>{i + 1}</span>}
                      </div>
                      <span style={{ fontSize: '0.58rem', fontWeight: isAct ? 700 : 500, color: textColor, maxWidth: '3.8rem', textAlign: 'center', lineHeight: 1.2, whiteSpace: 'normal' }}>
                        {opLabel(op).split('/')[0].trim()}
                      </span>
                      {isCrit && !isDone && (
                        <span style={{ fontSize: '0.5rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', letterSpacing: '0.03em' }}>critique</span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* DIAGRAMME DE GANTT */}
      {finEstimee && timeline.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem' }}>
          <p style={{ margin: '0 0 0.65rem', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--color-texte-doux)' }}>
            Diagramme de Gantt
          </p>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: '280px' }}>
              {/* Axe dates */}
              {axisLabels.length > 0 && (
                <div style={{ position: 'relative', marginLeft: '82px', height: '14px', marginBottom: '0.25rem' }}>
                  {axisLabels.map(({ label, p }, idx) => (
                    <span key={idx} style={{ position: 'absolute', left: `${p}%`, transform: 'translateX(-50%)', fontSize: '0.54rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                      {label}
                    </span>
                  ))}
                </div>
              )}
              {/* Barres */}
              {timeline.map(({ op, start, end, isActive }) => {
                const isCrit   = CRITICAL_OPS.includes(op.type)
                const barColor = isCrit ? '#f59e0b' : isActive ? '#3FA0D6' : '#94a3b8'
                const lp       = pct(start)
                const wp       = Math.max(pct(end) - lp, 3)
                return (
                  <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', marginBottom: '0.35rem' }}>
                    <div style={{ width: '82px', flexShrink: 0, fontSize: '0.62rem', fontWeight: isActive ? 700 : 500, color: isActive ? 'var(--color-ydem-dark)' : 'var(--color-texte)', textAlign: 'right', paddingRight: '0.45rem', lineHeight: 1.2 }}>
                      {opLabel(op).split('/')[0].trim()}
                    </div>
                    <div style={{ flex: 1, position: 'relative', height: '16px', background: '#f1f5f9', borderRadius: '3px' }}>
                      <div style={{ position: 'absolute', left: `${lp}%`, width: `${wp}%`, height: '100%', background: barColor, borderRadius: '3px', opacity: isActive ? 1 : 0.8 }} />
                      {todayPct !== null && (
                        <div style={{ position: 'absolute', left: `${todayPct}%`, top: '-3px', bottom: '-3px', width: '2px', background: '#ef4444', borderRadius: '1px', zIndex: 2 }} />
                      )}
                    </div>
                    {isCrit
                      ? <span style={{ fontSize: '0.58rem', color: '#f59e0b', flexShrink: 0, lineHeight: 1 }}>●</span>
                      : <span style={{ width: '0.7rem', flexShrink: 0 }} />}
                  </div>
                )
              })}
              {/* Légende */}
              <div style={{ display: 'flex', gap: '0.65rem', marginTop: '0.45rem', marginLeft: '82px', flexWrap: 'wrap' }}>
                {[
                  { color: '#3FA0D6', label: 'En cours',        line: false },
                  { color: '#f59e0b', label: 'Chemin critique', line: false },
                  { color: '#ef4444', label: "Aujourd'hui",     line: true  },
                ].map(({ color, label, line }) => (
                  <span key={label} style={{ fontSize: '0.55rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                    <span style={{ width: line ? '12px' : '8px', height: line ? '2px' : '8px', background: color, borderRadius: line ? '0' : '2px', display: 'inline-block', flexShrink: 0 }} />
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DÉTAIL des étapes */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>

        {doneOps.map(op => (
          <div key={op.id} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.5rem 0.85rem', background: 'var(--color-surface)', borderRadius: '0.6rem', border: '1px solid var(--color-bordure)', opacity: 0.55 }}>
            <span style={{ fontSize: '0.85rem', flexShrink: 0 }}>✅</span>
            <span style={{ flex: 1, fontSize: '0.85rem', fontWeight: 500 }}>{opLabel(op)}</span>
            <span style={{ fontSize: '0.7rem', color: '#16a34a', fontWeight: 700 }}>Terminé</span>
          </div>
        ))}

        {pendingOps.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', margin: '0.15rem 0' }}>
            <div style={{ flex: 1, height: '1.5px', background: 'var(--color-ydem)', opacity: 0.35 }} />
            <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--color-ydem-dark)', whiteSpace: 'nowrap', padding: '0.15rem 0.65rem', background: 'var(--color-ydem-light)', borderRadius: '999px', border: '1px solid var(--color-ydem)' }}>
              {isToday ? "Reprise aujourd'hui" : `Reprise le ${fmtPlan(repriseDate)}`}
            </span>
            <div style={{ flex: 1, height: '1.5px', background: 'var(--color-ydem)', opacity: 0.35 }} />
          </div>
        )}

        {timeline.map(({ op, rawDays, buffered, elapsed, isActive, start, end }, i) => {
          const isCrit = CRITICAL_OPS.includes(op.type)
          const desc   = opDesc(op)
          return (
            <div key={op.id} style={{ background: 'var(--color-surface)', borderRadius: '0.65rem', border: `1.5px solid ${isCrit && !isActive ? '#fcd34d' : isActive ? 'var(--color-ydem)' : 'var(--color-bordure)'}`, overflow: 'hidden', display: 'flex' }}>
              <div style={{ width: '4px', background: isCrit ? '#f59e0b' : isActive ? 'var(--color-ydem)' : '#e2e8f0', flexShrink: 0 }} />
              <div style={{ flex: 1, padding: '0.7rem 0.9rem' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.2rem' }}>
                      {isActive && (
                        <span style={{ fontSize: '0.58rem', background: 'var(--color-ydem)', color: '#fff', padding: '0.1rem 0.4rem', borderRadius: '3px', fontWeight: 700, letterSpacing: '0.04em' }}>EN COURS</span>
                      )}
                      {isCrit && (
                        <span style={{ fontSize: '0.58rem', background: '#fef3c7', color: '#92400e', padding: '0.1rem 0.4rem', borderRadius: '3px', fontWeight: 700, border: '1px solid #fcd34d' }}>CRITIQUE</span>
                      )}
                    </div>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: '0.9rem', color: isActive ? 'var(--color-ydem-dark)' : 'var(--color-texte)' }}>{opLabel(op)}</p>
                    {desc && <p style={{ margin: '0.15rem 0 0', fontSize: '0.72rem', color: 'var(--color-texte-doux)', lineHeight: 1.4 }}>{desc}</p>}
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    {rawDays > 0 ? (
                      <>
                        <p style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, lineHeight: 1, color: isCrit ? '#f59e0b' : isActive ? 'var(--color-ydem-dark)' : 'var(--color-texte)' }}>
                          {buffered}<span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--color-texte-doux)', marginLeft: '0.15rem' }}>j</span>
                        </p>
                        {isActive && elapsed > 0 && (
                          <p style={{ margin: '0.1rem 0 0', fontSize: '0.62rem', color: 'var(--color-texte-doux)' }}>{elapsed} j écoulé{elapsed > 1 ? 's' : ''}</p>
                        )}
                      </>
                    ) : (
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8' }}>—</p>
                    )}
                  </div>
                </div>
                {rawDays > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.45rem', padding: '0.25rem 0.55rem', background: 'var(--color-fond)', borderRadius: '0.4rem' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>
                      {i === 0 && isActive ? "jusqu'au" : 'du'}
                    </span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--color-texte)' }}>
                      {i === 0 && isActive ? fmtPlan(end) : `${fmtPlan(start)} → ${fmtPlan(end)}`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {pendingOps.length === 0 && (
          <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
            <p style={{ margin: 0 }}>Toutes les opérations sont terminées.</p>
          </div>
        )}
      </div>

      {/* Fin estimée */}
      {finEstimee && pendingOps.length > 0 && (
        <div style={{ marginTop: '0.75rem', padding: '0.75rem 1rem', background: '#f0fdf4', borderRadius: '0.65rem', border: '1.5px solid #86efac', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div>
            <p style={{ margin: 0, fontSize: '0.62rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#16a34a' }}>Fin estimée</p>
            <p style={{ margin: '0.15rem 0 0', fontWeight: 800, fontSize: '0.95rem', color: '#14532d' }}>{fmtLong(finEstimee)}</p>
          </div>
          <div style={{ textAlign: 'right' }}>
            <p style={{ margin: 0, fontSize: '0.62rem', color: '#16a34a', fontWeight: 700, textTransform: 'uppercase' }}>Total restant</p>
            <p style={{ margin: '0.15rem 0 0', fontWeight: 800, fontSize: '0.95rem', color: '#14532d' }}>{totalJours} j</p>
          </div>
        </div>
      )}

      {/* Export PDF */}
      <button onClick={handleExportPDF} disabled={exporting} className="btn btn-lg btn-full" style={{ marginTop: '0.85rem', background: '#1e293b', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
        {exporting ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={18} />}
        Exporter en PDF
      </button>

      {/* Disclaimer */}
      <p style={{ margin: '0.75rem 0 0', fontSize: '0.6rem', color: '#94a3b8', lineHeight: 1.55, padding: '0 0.15rem' }}>
        Planning prévisionnel établi à partir des données disponibles à la date d'édition. Les durées sont des estimations basées sur les prévisions initiales et l'avancement actuel. Elles peuvent évoluer selon les conditions météorologiques, les contraintes techniques ou tout autre aléa de chantier. Ce document est à usage interne uniquement et ne constitue pas un engagement contractuel.
      </p>
    </div>
  )
}

/* ── Page principale ────────────────────────────────────────── */

export default function RapportPage() {
  const { worksite: hookWorksite, operations: hookOps, loading: wsLoading } = useWorksite()
  const { user } = useAuth()

  const [reports,        setReports]        = useState<ReportRecord[]>([])
  const [loadingList,    setLoadingList]    = useState(true)
  const [currentReport,  setCurrentReport]  = useState<ReportRecord | null>(null)
  const [generating,     setGenerating]     = useState(false)
  const [genSuivi,       setGenSuivi]       = useState(false)
  const [genSablage,     setGenSablage]     = useState(false)
  const [showPlanning,   setShowPlanning]   = useState(false)
  const [suiviContent,   setSuiviContent]   = useState<any | null>(null)
  const [showSuiviEditor,setShowSuiviEditor]= useState(false)

  /* Sélecteur de chantier */
  const [allWorksites,  setAllWorksites]  = useState<Worksite[]>([])
  const [selectedWsId,  setSelectedWsId]  = useState<string | null>(null)
  const [overrideWs,    setOverrideWs]    = useState<Worksite | null>(null)
  const [overrideOps,   setOverrideOps]   = useState<Operation[]>([])

  /* Charge tous les chantiers pour le sélecteur */
  useEffect(() => {
    supabase.from('worksites').select('id,name,client,status,created_at').order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => setAllWorksites((data ?? []) as Worksite[]))
  }, [])

  /* Quand l'utilisateur sélectionne un chantier précis */
  useEffect(() => {
    if (!selectedWsId) { setOverrideWs(null); setOverrideOps([]); return }
    supabase.from('worksites').select('id,name,detail,client,location,paint_system,paint_spec,coats,status,created_by,created_at,conteneur_id,assigned_chef_id,worksite_type_id').eq('id', selectedWsId).single()
      .then(({ data }) => { if (data) setOverrideWs(data as Worksite) })
    supabase.from('operations').select('id,worksite_id,type,order,status,planned_hours,planned_days,initial_planned_hours,initial_planned_days,started_at,validated_at,validated_by,reopened,custom_label,step_checklist').eq('worksite_id', selectedWsId).order('"order"', { ascending: true })
      .then(({ data }) => setOverrideOps((data ?? []) as Operation[]))
  }, [selectedWsId])

  const worksite   = (selectedWsId ? overrideWs   : hookWorksite)
  const operations = (selectedWsId ? overrideOps  : hookOps)

  async function loadReports() {
    if (!worksite) return
    const { data } = await supabase.from('reports').select('*').eq('worksite_id', worksite.id).order('date', { ascending: false })
    setReports((data ?? []) as ReportRecord[])
    setLoadingList(false)
  }

  useEffect(() => { if (worksite) loadReports() }, [worksite?.id])

  async function generer(kind: 'avancement' | 'fin') {
    if (!worksite || !user) return
    setGenerating(true)
    try {
      const today    = new Date().toISOString().split('T')[0]
      const existing = reports.find(r => r.kind === kind && (kind === 'fin' || r.date === today))
      if (existing) { setCurrentReport(existing); return }
      const content  = await buildContent(worksite, operations)
      const { data, error } = await supabase.from('reports')
        .insert({ worksite_id: worksite.id, kind, date: today, content, locked: false })
        .select().single()
      if (error) { alert(`Erreur lors de la création du rapport.\n${error.message}`); return }
      if (data) { const r = data as ReportRecord; setReports(prev => [r, ...prev]); setCurrentReport(r) }
    } finally {
      setGenerating(false)
    }
  }

  async function genererSuivi() {
    if (!worksite) return
    setGenSuivi(true)
    try {
      const content = await buildSuiviContent(worksite, operations)
      setSuiviContent(content)
      setShowSuiviEditor(true)
    } finally {
      setGenSuivi(false)
    }
  }

  async function genererSablage() {
    if (!worksite) return
    setGenSablage(true)
    try {
      await exportSablagePDF(worksite, operations)
    } finally {
      setGenSablage(false)
    }
  }

  function onLocked(updated: ReportRecord) {
    setCurrentReport(updated)
    setReports(prev => prev.map(r => r.id === updated.id ? updated : r))
  }

  const toutesTerminees = operations.length > 0 && operations.every(o => o.status === 'terminee')

  if (wsLoading) return <Spinner />
  if (!worksite)  return <EmptyCard />

  if (showSuiviEditor && suiviContent) return (
    <SuiviEditor
      content={suiviContent}
      worksiteId={worksite.id}
      onBack={() => { setShowSuiviEditor(false); setSuiviContent(null) }}
      onSaved={(r) => setReports(prev => [r, ...prev])}
    />
  )

  if (showPlanning) return (
    <PlanningView operations={operations} worksite={worksite} onBack={() => setShowPlanning(false)} />
  )

  if (currentReport) return (
    <ReportDetail report={currentReport} user={user} onBack={() => setCurrentReport(null)} onLocked={onLocked} />
  )

  return (
    <div>
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0 0 0.5rem' }}>Rapports</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-texte)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {worksite?.name ?? '—'}
          </span>
          {allWorksites.length > 1 && (
            <select
              value={selectedWsId ?? ''}
              onChange={e => { setSelectedWsId(e.target.value || null); setCurrentReport(null) }}
              style={{ fontSize: '0.78rem', padding: '0.3rem 0.5rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', background: 'var(--color-fond)', color: 'var(--color-texte)', cursor: 'pointer', maxWidth: '160px', flexShrink: 0 }}
            >
              <option value="">Chantier actif</option>
              {allWorksites.map(w => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem' }}>

        <button className="btn btn-lg btn-full" onClick={() => setShowPlanning(true)}
          style={{ background: '#0f766e', color: '#fff', border: 'none' }}>
          <CalendarDays size={18} /> Planning chantier
        </button>

        <button className="btn btn-primary btn-lg btn-full" onClick={() => generer('avancement')} disabled={generating || genSuivi}>
          {generating ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Plus size={18} />}
          Rapport d'avancement client
        </button>

        <button className="btn btn-lg btn-full" onClick={genererSuivi} disabled={generating || genSuivi || genSablage}
          style={{ background: '#0f4c75', color: '#fff', border: 'none' }}>
          {genSuivi ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <ClipboardList size={18} />}
          Rapport technique — photos, réserves, traçabilité (PDF)
        </button>

        <button className="btn btn-lg btn-full" onClick={genererSablage} disabled={generating || genSuivi || genSablage}
          style={{ background: '#374151', color: '#fff', border: 'none' }}>
          {genSablage ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <Download size={18} />}
          Rapport sablage — tôlerie, surfaces, rugosité (PDF)
        </button>

        <button className="btn btn-lg btn-full" onClick={() => generer('fin')} disabled={generating || genSuivi || !toutesTerminees}
          style={{ background: toutesTerminees ? '#7c3aed' : undefined, color: toutesTerminees ? '#fff' : undefined, border: toutesTerminees ? 'none' : undefined, opacity: !toutesTerminees ? 0.5 : 1 }}>
          {generating ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} /> : <FileText size={18} />}
          Rapport de fin de chantier
        </button>
        {!toutesTerminees && <p style={{ margin: '-0.25rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)', textAlign: 'center' }}>
          Disponible quand toutes les opérations sont terminées
        </p>}
      </div>

      {loadingList ? <Spinner /> : reports.length === 0 ? (
        <p style={{ textAlign: 'center', color: 'var(--color-texte-doux)', fontSize: '0.85rem', margin: '1rem 0' }}>
          Aucun rapport sauvegardé. Génère-en un ci-dessus.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <p style={{ margin: '0 0 0.25rem', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Rapports sauvegardés
          </p>
          {reports.map(r => (
            <button key={r.id} className="card"
              onClick={() => r.kind === 'suivi' ? exportSuiviPDF(r.content as any) : setCurrentReport(r)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', textAlign: 'left', cursor: 'pointer', width: '100%' }}>
              <span style={{ fontSize: '1.25rem' }}>{r.kind === 'fin' ? '🏁' : r.kind === 'suivi' ? '📋' : '📊'}</span>
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem', color: r.kind === 'fin' ? '#7c3aed' : r.kind === 'suivi' ? '#0f4c75' : 'var(--color-ydem)' }}>
                  {r.kind === 'fin' ? 'Fin de chantier' : r.kind === 'suivi' ? `Rapport technique — ${new Date(r.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}` : `Avancement — ${new Date(r.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}
                </p>
                <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>{fmtDate(r.date)}</p>
              </div>
              {r.kind !== 'suivi' && (r.locked
                ? <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.75rem', color: '#16a34a', fontWeight: 700 }}><Lock size={13} />Validé</span>
                : <span style={{ fontSize: '0.75rem', color: '#ea580c', fontWeight: 700 }}>Brouillon</span>)}
              <ChevronRight size={16} color="var(--color-texte-doux)" />
            </button>
          ))}
        </div>
      )}
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

/* ── ReportDetail ────────────────────────────────────────────── */

function ReportDetail({ report, user, onBack, onLocked }: {
  report: ReportRecord; user: ReturnType<typeof useAuth>['user']
  onBack: () => void; onLocked: (r: ReportRecord) => void
}) {
  const { verifyPin } = useAuth()
  const [showPin,    setShowPin]    = useState(false)
  const [pinErreur, setPinErreur]  = useState<string | null>(null)
  const [pinLoading, setPinLoading] = useState(false)

  const c  = report.content as any
  const av = c.avancement ?? {}

  /* Valeurs NaN-safe */
  const pctGlobal  = Number.isFinite(Number(av.pct_global)) ? Number(av.pct_global) : null
  const hReal      = Number.isFinite(Number(av.heures_realisees)) ? Number(av.heures_realisees) : null
  const barW       = Math.min(pctGlobal ?? 0, 100)
  const overBudget = (pctGlobal ?? 0) > 100

  async function valider(pin: string) {
    if (!user) return
    setPinLoading(true); setPinErreur(null)
    if (!(await verifyPin(pin))) { setPinErreur('PIN incorrect.'); setPinLoading(false); return }
    const now = new Date().toISOString()
    const { error } = await supabase.from('reports').update({ locked: true, validated_by: user.id, validated_at: now }).eq('id', report.id)
    if (error) { setPinErreur('Erreur lors de la validation.'); setPinLoading(false); return }
    setPinLoading(false); setShowPin(false)
    onLocked({ ...report, locked: true, validated_by: user!.id, validated_at: now })
  }

  return (
    <div style={{ paddingBottom: '2.5rem' }}>

      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '1.5rem' }}>
        <button onClick={onBack} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.3rem 0.1rem', color: 'var(--color-texte-doux)', flexShrink: 0 }}>
          <ChevronLeft size={22} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--color-texte)' }}>
              {report.kind === 'fin' ? 'Rapport de fin de chantier' : "Rapport d'avancement"}
            </h1>
            {report.locked
              ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontSize: '0.72rem', color: '#15803d', fontWeight: 700, background: '#dcfce7', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                  <Lock size={10} /> Validé
                </span>
              : <span style={{ fontSize: '0.72rem', color: '#92400e', fontWeight: 600, background: '#fef3c7', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                  Brouillon
                </span>}
          </div>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--color-texte-doux)' }}>{fmtDate(report.date)}</p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>

        {/* Fiche chantier */}
        <div className="card" style={{ padding: '0.9rem 1rem' }}>
          <p style={{ margin: '0 0 0.6rem', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-texte-doux)' }}>Chantier</p>
          <p style={{ margin: '0 0 0.1rem', fontWeight: 700, fontSize: '1rem', color: 'var(--color-texte)' }}>{c.worksite?.name ?? '—'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem 1rem', marginTop: '0.6rem' }}>
            <InfoLine label="Client" value={c.worksite?.client} />
            <InfoLine label="Lieu"   value={c.worksite?.location} />
            {c.worksite?.paint_system && (
              <InfoLine label="Système peinture" value={`${c.worksite.paint_system}${c.worksite.coats ? ` — ${c.worksite.coats} couche${c.worksite.coats > 1 ? 's' : ''}` : ''}`} />
            )}
          </div>
        </div>

        {/* Avancement */}
        <div className="card" style={{ padding: '0.9rem 1rem' }}>
          <p style={{ margin: '0 0 0.7rem', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-texte-doux)' }}>Avancement global</p>

          {pctGlobal != null ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem', marginBottom: '0.55rem' }}>
                <span style={{ fontSize: '2.8rem', fontWeight: 900, lineHeight: 1, color: overBudget ? '#b45309' : 'var(--color-ydem-dark)' }}>{pctGlobal}</span>
                <span style={{ fontSize: '1.4rem', fontWeight: 700, color: overBudget ? '#b45309' : 'var(--color-ydem)' }}>%</span>
                <span style={{ fontSize: '0.82rem', color: 'var(--color-texte-doux)', marginLeft: '0.2rem' }}>du temps prévu réalisé</span>
              </div>
              <div style={{ height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden', marginBottom: '0.9rem' }}>
                <div style={{ height: '100%', width: `${barW}%`, background: overBudget ? '#f59e0b' : 'var(--color-ydem)', borderRadius: '4px', transition: 'width 0.4s' }} />
              </div>
            </>
          ) : (
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--color-texte-doux)', fontStyle: 'italic' }}>
              Avancement non calculable — heures prévues non renseignées
            </p>
          )}

          <div style={{ display: 'flex', gap: '0', flexWrap: 'wrap', borderTop: '1px solid var(--color-bordure)', paddingTop: '0.75rem' }}>
            <StatCell value={hReal != null ? `${hReal} h` : '—'} label="réalisées" />
            <StatCell value={`${av.ops_terminees ?? 0} / ${av.ops_total ?? 0}`} label="étapes" />
            {(av.jours_restants ?? 0) > 0 && <StatCell value={`${av.jours_restants} j`} label="restants" accent />}
          </div>
        </div>

        {/* Opérations — 3 sections : fait / en cours / à faire */}
        {(() => {
          const ops     = (c.operations ?? []) as any[]
          const done    = ops.filter(o => o.status === 'terminee')
          const active  = ops.filter(o => o.status === 'en_cours')
          const pending = ops.filter(o => o.status === 'a_venir')

          function OpSectionTitle({ children }: { children: React.ReactNode }) {
            return (
              <p style={{ margin: '0 0 0.45rem', fontSize: '0.68rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--color-texte-doux)' }}>
                {children}
              </p>
            )
          }

          function OpCard({ op, accent, children }: { op: any; accent: string; children: React.ReactNode }) {
            const photos = (op.photos ?? []).filter((p: any) => p.url)
            return (
              <div style={{ display: 'flex', alignItems: 'stretch', marginBottom: '0.4rem' }}>
                <div style={{ width: '3px', background: accent, borderRadius: '3px', flexShrink: 0, marginRight: '0.75rem' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ margin: '0 0 0.2rem', fontWeight: 700, fontSize: '0.92rem' }}>{op.label}</p>
                  {children}
                  {photos.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                      {photos.map((ph: any, pi: number) => (
                        <div key={pi}>
                          <div style={{ width: '60px', height: '60px', borderRadius: '6px', overflow: 'hidden', background: '#f1f5f9', border: '1px solid var(--color-bordure)' }}>
                            <img src={ph.url} alt={photoLabel(ph.type ?? '')} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                          </div>
                          <p style={{ margin: '0.15rem 0 0', fontSize: '0.58rem', color: 'var(--color-texte-doux)', textAlign: 'center', maxWidth: '60px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {photoLabel(ph.type ?? '')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          }

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>

              {/* CE QUI A ÉTÉ FAIT */}
              {done.length > 0 && (
                <div className="card">
                  <OpSectionTitle>✅ Ce qui a été fait</OpSectionTitle>
                  {done.map((op: any) => (
                    <OpCard key={op.type} op={op} accent="#22c55e">
                      <p style={{ margin: 0, fontSize: '0.78rem', color: '#15803d', fontWeight: 600 }}>
                        {op.validated_at
                          ? `Validé le ${fmtDate(op.validated_at)}`
                          : 'Terminé'}
                        {op.actual_h > 0 ? ` · ${op.actual_h} h réalisées` : ''}
                      </p>
                    </OpCard>
                  ))}
                </div>
              )}

              {/* EN COURS */}
              {active.map((op: any) => {
                const pctTemps = Number.isFinite(Number(op.pct_temps)) ? Number(op.pct_temps) : null
                return (
                  <div key={op.type} className="card" style={{ border: '1.5px solid var(--color-ydem)' }}>
                    <OpSectionTitle>🔵 En cours</OpSectionTitle>
                    <OpCard op={op} accent="var(--color-ydem)">
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        {op.started_at && (
                          <span>Démarré le <strong style={{ color: 'var(--color-texte)' }}>{fmtDate(op.started_at)}</strong></span>
                        )}
                        {op.actual_h > 0 && (
                          <span style={{ fontWeight: 600, color: 'var(--color-ydem-dark)' }}>{op.actual_h} h réalisées</span>
                        )}
                        {op.planned_d && (
                          <span>{op.planned_d} jour{op.planned_d > 1 ? 's' : ''} planifiés</span>
                        )}
                        {op.estimated_end && (
                          <span style={{ fontWeight: 700, color: 'var(--color-ydem-dark)' }}>
                            Fin estimée : {fmtPlan(parseLocalDate(op.estimated_end))}
                          </span>
                        )}
                      </div>
                      {pctTemps != null && (
                        <div style={{ height: '5px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden', marginTop: '0.5rem' }}>
                          <div style={{ height: '100%', width: `${Math.min(pctTemps, 100)}%`, background: 'var(--color-ydem)', borderRadius: '3px' }} />
                        </div>
                      )}
                    </OpCard>
                  </div>
                )
              })}

              {/* CE QU'IL RESTE À FAIRE */}
              {pending.length > 0 && (
                <div className="card">
                  <OpSectionTitle>⬜ Ce qu'il reste à faire</OpSectionTitle>
                  {pending.map((op: any) => (
                    <OpCard key={op.type} op={op} accent="#cbd5e1">
                      <div style={{ fontSize: '0.78rem', color: 'var(--color-texte-doux)', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                        {op.planned_d && (
                          <span>{op.planned_d} jour{op.planned_d > 1 ? 's' : ''} prévus</span>
                        )}
                        {op.estimated_start && op.estimated_end && (
                          <span style={{ fontWeight: 600, color: 'var(--color-texte)' }}>
                            {fmtPlan(parseLocalDate(op.estimated_start))} → {fmtPlan(parseLocalDate(op.estimated_end))}
                          </span>
                        )}
                      </div>
                    </OpCard>
                  ))}
                </div>
              )}

              {ops.length === 0 && (
                <div className="card" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--color-texte-doux)' }}>
                  <p style={{ margin: 0, fontStyle: 'italic', fontSize: '0.85rem' }}>Aucune opération enregistrée.</p>
                </div>
              )}
            </div>
          )
        })()}

        {/* Actions */}
        <button onClick={() => exportPDF(report)} className="btn btn-lg btn-full"
          style={{ background: '#1e293b', color: '#fff', border: 'none' }}>
          <Download size={18} /> Exporter en PDF
        </button>

        {!report.locked ? (
          <button className="btn btn-primary btn-lg btn-full" onClick={() => setShowPin(true)}>
            <Lock size={18} /> Valider et verrouiller ce rapport
          </button>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.85rem', background: '#dcfce7', borderRadius: '0.75rem', border: '1px solid #bbf7d0' }}>
            <Lock size={15} color="#15803d" />
            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#14532d' }}>
              Validé le {new Date(report.validated_at!).toLocaleDateString('fr-FR')} — non modifiable
            </span>
          </div>
        )}
      </div>

      {showPin && (
        <PinModal titre="Valider le rapport" description="Saisis ton PIN chef pour verrouiller définitivement ce rapport." onConfirm={valider} onCancel={() => { setShowPin(false); setPinErreur(null) }} erreur={pinErreur} loading={pinLoading} />
      )}
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

/* ── Sous-composants ─────────────────────────────────────────── */

function InfoLine({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p style={{ margin: 0, fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-texte-doux)' }}>{label}</p>
      <p style={{ margin: '0.1rem 0 0', fontSize: '0.84rem', color: 'var(--color-texte)', fontWeight: 500 }}>{value ?? '—'}</p>
    </div>
  )
}

function StatCell({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <div style={{ flex: 1, textAlign: 'center', padding: '0 0.25rem' }}>
      <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: accent ? '#b45309' : 'var(--color-ydem-dark)' }}>{value}</p>
      <p style={{ margin: 0, fontSize: '0.68rem', color: 'var(--color-texte-doux)' }}>{label}</p>
    </div>
  )
}

function Spinner() {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}

function EmptyCard() {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
      <FileText size={32} style={{ margin: '0 auto 0.5rem', color: 'var(--color-ydem)' }} />
      <p style={{ margin: 0 }}>Aucun chantier actif trouvé.</p>
    </div>
  )
}
