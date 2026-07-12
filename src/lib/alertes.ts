import type { InstallationEquipement } from '@/types'

/* ── Seuils (modifiables ici, jamais en dur dans les composants) ── */
export const SEUILS = {
  gnr_pct_danger:     20,   // % GNR → danger
  gnr_autonomie_h:     1,   // h autonomie compresseur → danger
  tremie_autonomie_min: 30, // min autonomie trémie → danger
  seau_alerte_pct:    85,   // % remplissage seau → alerte
} as const

/* ── Types ── */
export type NiveauAlerte = 'ok' | 'warning' | 'danger'

export interface EtatEquipement {
  niveau:    NiveauAlerte
  valeur:    number          // pct ou autonomie selon le type
  autonomieH: number | null  // null si débit nul / non applicable
}

/* ── Calculs GNR compresseur ── */
export function etatGNR(
  litresRestants: number,
  capacite: number,
  autonomieH: number | null,
): EtatEquipement {
  const pct = capacite > 0 ? Math.round((litresRestants / capacite) * 100) : 0
  const niveau: NiveauAlerte =
    pct <= SEUILS.gnr_pct_danger || (autonomieH !== null && autonomieH < SEUILS.gnr_autonomie_h)
      ? 'danger'
      : pct <= 35
      ? 'warning'
      : 'ok'
  return { niveau, valeur: pct, autonomieH }
}

/* ── Calcul trémie ── */
export function etatTremie(
  kgRestants: number,
  kgTotal: number,
  debitKgH: number,
): EtatEquipement {
  const pct = kgTotal > 0 ? Math.round((kgRestants / kgTotal) * 100) : 0
  const autonomieH = debitKgH > 0 ? kgRestants / debitKgH : null
  const autonomieMin = autonomieH !== null ? autonomieH * 60 : null
  const niveau: NiveauAlerte =
    (autonomieMin !== null && autonomieMin < SEUILS.tremie_autonomie_min) || pct < 10
      ? 'danger'
      : pct < 25
      ? 'warning'
      : 'ok'
  return { niveau, valeur: pct, autonomieH }
}

/* ── Calcul dépoussiéreur ── */
export function etatSeau(fillPct: number): EtatEquipement {
  const niveau: NiveauAlerte =
    fillPct >= SEUILS.seau_alerte_pct ? 'danger'
    : fillPct >= 70                   ? 'warning'
    : 'ok'
  return { niveau, valeur: fillPct, autonomieH: null }
}

/* ── Couleur associée à un niveau ── */
export function couleurNiveau(n: NiveauAlerte): string {
  return n === 'danger' ? '#dc2626' : n === 'warning' ? '#d97706' : '#16a34a'
}

/* ── Formater une autonomie ── */
export function fmtAutonomie(h: number | null): string {
  if (h === null || h <= 0) return ''
  if (h < 1) {
    const min = Math.round(h * 60)
    return `≈ ${min} min`
  }
  const hh = Math.floor(h)
  const mm = Math.round((h - hh) * 60)
  return mm > 0 ? `≈ ${hh}h${String(mm).padStart(2, '0')}` : `≈ ${hh}h`
}

/* ── Badge partage : nombre de sableuses qui référencent un IE ── */
export function badgePartage(
  ieId: string,
  sharingMap: Map<string, InstallationEquipement[]>,
): number {
  return sharingMap.get(ieId)?.length ?? 0
}
