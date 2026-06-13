/* Types principaux de l'application Ydem */

export type Role = 'operator' | 'chef' | 'gestion' | 'admin'

export type OperationType =
  | 'installation'
  | 'protection'
  | 'sablage'
  | 'rincage'
  | 'peinture'
  | 'repli'

export type OperationStatus = 'a_venir' | 'en_cours' | 'terminee'
export type WorksiteStatus = 'preparation' | 'en_cours' | 'termine'

export interface User {
  id: string
  name: string
  initials: string
  role: Role
  pin?: string
  email: string
}

export interface Worksite {
  id: string
  name: string
  detail: string | null
  client: string
  location: string
  paint_system: string | null
  paint_spec: string | null
  coats: number | null
  status: WorksiteStatus
  created_by: string
  created_at: string
  conteneur_id: string | null
  assigned_chef_id: string | null
  worksite_type_id: string | null
}

export type CategorieConteneur =
  | 'sableuse'
  | 'caisse_outils'
  | 'spot'
  | 'flexible'
  | 'caisse_reparation'
  | 'piece_detachee'
  | 'consommable'
  | 'autre'

export interface Conteneur {
  id: string
  name: string
  description: string | null
  created_at: string
}

export type EtatItem = 'ok' | 'panne' | 'usure'

export interface ConteneurItem {
  id: string
  conteneur_id: string
  categorie: CategorieConteneur
  label: string
  qty: number
  unit: string
  etat: EtatItem
  updated_at: string
}

export const CATEGORIE_CFG: Record<CategorieConteneur, { label: string; emoji: string }> = {
  sableuse:          { label: 'Sableuse',             emoji: '🔩' },
  caisse_outils:     { label: 'Caisse à outils',      emoji: '🧰' },
  spot:              { label: 'Spot / éclairage',     emoji: '💡' },
  flexible:          { label: 'Flexible',             emoji: '〰️' },
  caisse_reparation: { label: 'Caisse de réparation', emoji: '🩹' },
  piece_detachee:    { label: 'Pièces détachées',     emoji: '⚙️' },
  consommable:       { label: 'Consommables',         emoji: '📦' },
  autre:             { label: 'Autre',                emoji: '📋' },
}

export interface Operation {
  id: string
  worksite_id: string
  type: OperationType | string   // string pour les étapes personnalisées
  order: number
  status: OperationStatus
  planned_hours: number | null
  planned_days: number | null
  initial_planned_hours: number | null
  initial_planned_days: number | null
  started_at: string | null
  validated_at: string | null
  validated_by: string | null
  reopened: boolean
  custom_label: string | null                      // libellé personnalisé (types de chantier custom)
  step_checklist: StepChecklistItem[] | null        // checklist fin d'étape embarquée
  step_checklist_debut: StepChecklistItem[] | null  // checklist matin standard spécifique à cette étape
  step_checklist_debut_confine: StepChecklistItem[] | null  // idem — espace confiné
}

export interface StepChecklistItem {
  id: string
  label: string
  bloquant: boolean
}

export interface WorksiteTypeStep {
  id: string
  label: string
  ordre: number
  checklist:                StepChecklistItem[]  // fin d'étape
  checklist_debut:          StepChecklistItem[]  // matin standard quand cette étape est active
  checklist_debut_confine:  StepChecklistItem[]  // matin confiné quand cette étape est active
}

export interface WorksiteType {
  id: string
  name: string
  description: string | null
  steps: WorksiteTypeStep[]
  checklist_debut:         StepChecklistItem[]   // matin — version standard
  checklist_debut_confine: StepChecklistItem[]   // matin — espace confiné
  created_at: string
  created_by: string | null
}

/* Retourne le libellé d'une opération (custom ou standard) */
export function opLabel(op: Pick<Operation, 'custom_label' | 'type'>): string {
  if (op.custom_label) return op.custom_label
  return OPERATION_LABELS[op.type as OperationType] ?? op.type
}

export interface TimeEntry {
  id: string
  user_id: string
  worksite_id: string
  operation_id: string | null
  date: string
  clock_in: string
  clock_out: string | null
  pause_min: number
  source: 'tablette' | 'manuelle'
  server_timestamp: string
  corrected_by: string | null
  corrected_at: string | null
  correction_reason: string | null
  validated_by: string | null
  validated_at: string | null
}

export interface ChecklistItem {
  id: string
  label: string
  bloquant: boolean
}

export interface ChecklistTemplate {
  id: string
  scope: 'debut_journee' | 'debut_journee_confine' | 'operation'
  operation_type: OperationType | null
  items: ChecklistItem[]
  defined_by: string | null
}

export interface ChecklistInstance {
  id: string
  operation_id: string | null
  worksite_id: string | null
  date: string | null
  template_id: string
  checked_items: Record<string, boolean>
  checked_by: string | null
  verified_by_chef: string | null
  created_at: string
}

export interface Photo {
  id: string
  operation_id: string | null
  worksite_id: string
  type: string
  url: string
  taken_by: string | null
  taken_at: string
}

export interface Reserve {
  id: string
  worksite_id: string
  zone_id: string | null
  title: string
  photo_url: string | null
  severity: 'faible' | 'moyenne' | 'critique' | null
  status: 'ouverte' | 'traitee'
  assigned_to: string | null
  created_by: string | null
  created_at: string
  resolved_at: string | null
}

export interface Request {
  id: string
  user_id: string
  worksite_id: string
  level: 1 | 2 | 3
  kind: 'info' | 'materiel' | 'panne' | 'securite'
  article: string | null
  qty: number | null
  description: string | null
  at: string
  handled: boolean
}

export interface ConsommablePlanifie {
  id: string
  worksite_id: string
  kind: 'abrasif' | 'petit' | 'epi'
  label: string
  qty_planned: number
  unit: string
}

export interface ConsommableEcart {
  id: string
  worksite_id: string
  operation_id: string | null
  kind: 'abrasif' | 'petit' | 'epi'
  qty_extra: number
  reason: string | null
  reported_by: string | null
  at: string
}

export interface JournalEntry {
  id: string
  type: string
  author: string | null
  role: string
  at: string
  action: string
  detail: Record<string, unknown>
  conditions: string | null
  reason: string | null
}

/* Libellés lisibles pour les types d'opération */
export const OPERATION_LABELS: Record<OperationType, string> = {
  installation: 'Installation',
  protection:   'Protection / Masquage',
  sablage:      'Sablage',
  rincage:      'Rinçage / Re-sablage',
  peinture:     'Peinture',
  repli:        'Repli / Contrôle final',
}

/* Photos obligatoires (bloquantes) par type d'opération */
export const PHOTOS_OBLIGATOIRES: Partial<Record<OperationType, { type: string; label: string }[]>> = {
  sablage: [
    { type: 'sablage_surface',  label: 'Surface sablée' },
    { type: 'sablage_rugosite', label: 'Mesure de rugosité' },
  ],
  peinture: [
    { type: 'peinture_wft',  label: 'Jauge WFT' },
    { type: 'peinture_zone', label: 'Zone peinte' },
  ],
  repli: [
    { type: 'repli_dft',  label: 'Mesure DFT' },
    { type: 'repli_zone', label: 'Zone livrée' },
  ],
}
