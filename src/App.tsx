import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'

import LoginPage from '@/pages/LoginPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import logoYdem from '@/assets/logo-ydem.png'

import OperatorLayout from '@/layouts/OperatorLayout'
import OperationPage from '@/pages/operator/OperationPage'
import PhotosPage from '@/pages/operator/PhotosPage'
import OperatorChantierPage from '@/pages/operator/ChantierPage'
import SignalerPage from '@/pages/operator/SignalerPage'
import OperatorChecklistPage from '@/pages/operator/ChecklistPage'

import ChefLayout from '@/layouts/ChefLayout'
import ChefChantierPage from '@/pages/chef/ChantierPage'
import ValiderPage from '@/pages/chef/ValiderPage'
import EquipePage from '@/pages/chef/EquipePage'
import RapportPage from '@/pages/chef/RapportPage'
import SignalementsPage from '@/pages/chef/SignalementsPage'
import ConsommablesPage from '@/pages/chef/ConsommablesPage'

import InstallationEntryPage  from '@/pages/installation/InstallationEntryPage'
import VueInstallationPage    from '@/pages/installation/VueInstallationPage'
import ParcMaterielPage        from '@/pages/installation/ParcMaterielPage'
import CreateInstallationPage  from '@/pages/installation/CreateInstallationPage'
import CompresseurPage         from '@/pages/installation/CompresseurPage'
import DemarrageJourneePage    from '@/pages/installation/DemarrageJourneePage'
import SuiviTerrainPage        from '@/pages/installation/SuiviTerrainPage'
import EquipementDetailPage    from '@/pages/installation/EquipementDetailPage'

import GestionLayout from '@/layouts/GestionLayout'
import VueEnsemblePage from '@/pages/direction/VueEnsemblePage'
import NouveauChantierPage from '@/pages/direction/NouveauChantierPage'
import ChantierDetailPage from '@/pages/direction/ChantierDetailPage'
import ReservesPage from '@/pages/direction/ReservesPage'
import JournalPage from '@/pages/direction/JournalPage'
import ConteneursPage from '@/pages/direction/ConteneursPage'
import ConteneurDetailPage from '@/pages/direction/ConteneurDetailPage'
import ChecklistsPage from '@/pages/direction/ChecklistsPage'
import WorksiteTypesPage from '@/pages/direction/WorksiteTypesPage'
import GestionEquipePage from '@/pages/direction/EquipePage'
import RecapHebdoPage    from '@/pages/direction/RecapHebdoPage'
import BlocagesPage      from '@/pages/direction/BlocagesPage'
import AdminPage         from '@/pages/admin/AdminPage'

/* Redirige vers les bonnes routes selon le rôle */
function HomeRedirect() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/connexion" replace />

  switch (user.role) {
    case 'operator': return <Navigate to="/operateur/operation" replace />
    case 'chef':     return <Navigate to="/chef/chantier" replace />
    case 'gestion':
    case 'admin':    return <Navigate to="/direction/vue-ensemble" replace />
    default:         return <Navigate to="/connexion" replace />
  }
}

/* Protège les routes — redirige vers /connexion si pas connecté */
function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles: string[] }) {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />
  if (!user) return <Navigate to="/connexion" replace />
  if (!roles.includes(user.role)) return <Navigate to="/" replace />

  return <>{children}</>
}

function LoadingScreen() {
  return (
    <div
      style={{
        minHeight: '100svh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: '1rem',
        background: 'var(--color-ydem-bg)',
      }}
    >
      <img src={logoYdem} alt="Ydem" style={{ height: '48px', objectFit: 'contain' }} />
      <p style={{ color: 'var(--color-texte-doux)', margin: 0, fontSize: '0.9rem' }}>
        Chargement…
      </p>
    </div>
  )
}

function AppRoutes() {
  const { user, loading } = useAuth()

  if (loading) return <LoadingScreen />

  return (
    <Routes>
      {/* Page de connexion */}
      <Route
        path="/connexion"
        element={user ? <Navigate to="/" replace /> : <LoginPage />}
      />

      {/* Redirection racine selon le rôle */}
      <Route path="/" element={<HomeRedirect />} />

      {/* Routes opérateur */}
      <Route
        path="/operateur"
        element={
          <ProtectedRoute roles={['operator', 'chef', 'admin']}>
            <OperatorLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="operation" replace />} />
        <Route path="operation" element={<OperationPage />} />
        <Route path="checklist" element={<OperatorChecklistPage />} />
        <Route path="photos"    element={<PhotosPage />} />
        <Route path="chantier"  element={<OperatorChantierPage />} />
        <Route path="signaler"  element={<SignalerPage />} />
      </Route>

      {/* Routes chef */}
      <Route
        path="/chef"
        element={
          <ProtectedRoute roles={['chef', 'admin']}>
            <ChefLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="chantier" replace />} />
        <Route path="chantier"      element={<ChefChantierPage />} />
        <Route path="valider"       element={<ValiderPage />} />
        <Route path="equipe"        element={<EquipePage />} />
        <Route path="consommables"  element={<ConsommablesPage />} />
        <Route path="rapport"       element={<RapportPage />} />
        <Route path="signalements"  element={<SignalementsPage />} />
        <Route path="conteneur/:id" element={<ConteneurDetailPage />} />
        <Route path="installation"                    element={<InstallationEntryPage />} />
        <Route path="installation/vue"                element={<VueInstallationPage />} />
        <Route path="installation/parc"               element={<ParcMaterielPage />} />
        <Route path="installation/creer"              element={<CreateInstallationPage />} />
        <Route path="installation/compresseur/:id"    element={<CompresseurPage />} />
        <Route path="installation/demarrage"          element={<DemarrageJourneePage />} />
        <Route path="installation/terrain"             element={<SuiviTerrainPage />} />
        <Route path="installation/equipement/:ieId"   element={<EquipementDetailPage />} />
      </Route>

      {/* Routes direction */}
      <Route
        path="/direction"
        element={
          <ProtectedRoute roles={['gestion', 'admin']}>
            <GestionLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="vue-ensemble" replace />} />
        <Route path="vue-ensemble"    element={<VueEnsemblePage />} />
        <Route path="equipe"          element={<GestionEquipePage />} />
        <Route path="admin"           element={<AdminPage />} />
        <Route path="chantier/:id"    element={<ChantierDetailPage />} />
        <Route path="conteneurs"      element={<ConteneursPage />} />
        <Route path="conteneur/:id"   element={<ConteneurDetailPage />} />
        <Route path="reserves"        element={<ReservesPage />} />
        <Route path="blocages"        element={<BlocagesPage />} />
        <Route path="journal"         element={<JournalPage />} />
        <Route path="checklists"      element={<ChecklistsPage />} />
        <Route path="types-chantier"  element={<WorksiteTypesPage />} />
      </Route>

      {/* Formulaire nouveau chantier — plein écran sans bottom nav */}
      <Route
        path="/direction/nouveau-chantier"
        element={
          <ProtectedRoute roles={['gestion', 'admin']}>
            <NouveauChantierPage />
          </ProtectedRoute>
        }
      />

      {/* Récap hebdo — plein écran sans bottom nav */}
      <Route
        path="/direction/recap-hebdo"
        element={
          <ProtectedRoute roles={['gestion', 'admin']}>
            <RecapHebdoPage />
          </ProtectedRoute>
        }
      />

      {/* Détail conteneur — accessible chef et direction, sans bottom nav */}
      <Route
        path="/chef/conteneur/:id"
        element={
          <ProtectedRoute roles={['chef', 'admin']}>
            <ConteneurDetailPage />
          </ProtectedRoute>
        }
      />

      {/* Reset mot de passe — accessible sans être connecté */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Route inconnue → accueil */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
