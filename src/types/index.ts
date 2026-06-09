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
  coats: number | null
  status: WorksiteStatus
  created_by: string
  created_at: string
}

export interface Operation {
  id: string
  worksite_id: string
  type: OperationType
  order: number
  status: OperationStatus
  planned_hours: number | null
  started_at: string | null
  validated_at: string | null
  validated_by: string | null
  reopened: boolean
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
