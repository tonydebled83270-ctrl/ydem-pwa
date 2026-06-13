import { Navigate } from 'react-router-dom'

/* Redirigé vers Types de chantier (page unifiée) */
export default function ChecklistsPage() {
  return <Navigate to="/direction/types-chantier" replace />
}
