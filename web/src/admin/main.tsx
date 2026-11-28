/**
 * Back-office RH – point d'entrée.
 * Toutes les pages sont sous /admin/ (ex. /admin/annonces) et travaillent
 * dans l'entité choisie en haut de l'écran.
 */
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import '@fontsource-variable/cairo';
import '../styles.css';
import type { Permission } from '@baladna/shared';
import { AccountPage } from './account/AccountPage';
import { AlertPage } from './alerts/AlertPage';
import { FormPage } from './announcements/FormPage';
import { SuggestionsPage } from './suggestions/SuggestionsPage';
import { SupervisionPage } from './screens/SupervisionPage';
import { InspirationPage } from './inspiration/InspirationPage';
import { NominationsPage } from './nominations/NominationsPage';
import { ListPage } from './announcements/ListPage';
import { AuditPage } from './audit/AuditPage';
import { AuthProvider, useAccess, useAuth } from './auth';
import { I18nProvider } from './i18n';
import { Layout } from './Layout';
import { LoginPage } from './LoginPage';
import { OrganizationsPage } from './organizations/OrganizationsPage';
import { OrgProvider, useOrg } from './org';
import { RolesPage } from './roles/RolesPage';
import { SafetyPage } from './safety/SafetyPage';
import { SchedulesPage } from './schedules/SchedulesPage';
import { ScreensPage } from './screens/ScreensPage';
import { TickerPage } from './ticker/TickerPage';
import { Spinner } from './ui';
import { UsersPage } from './users/UsersPage';
import { PresentationFormPage } from './presentations/PresentationFormPage';
import { PresentationsPage } from './presentations/PresentationsPage';
import { PresenterPage } from './presentations/PresenterPage';
import { VideoFormPage } from './videos/VideoFormPage';
import { VideosPage } from './videos/VideosPage';

/** Page réservée à qui a l'un de ces privilèges dans l'entité courante (sinon retour au compte). */
function RequirePerm({ perms, children }: { perms: Permission[]; children: ReactNode }) {
  const { can } = useOrg();
  return perms.some(can) ? children : <Navigate to="/compte" replace />;
}

/** Page réservée aux gestionnaires de toutes les entités. */
function RequireGlobal({ perm, children }: { perm: Permission; children: ReactNode }) {
  const access = useAccess();
  return access.canGlobally(perm) ? children : <Navigate to="/compte" replace />;
}

function AppRoutes() {
  const { org, can } = useOrg();
  // Première page : la plus utile selon les droits.
  const home = can('announcements.view')
    ? '/annonces'
    : can('screens.view')
      ? '/ecrans'
      : can('employeeOfMonth.propose') || can('employeeOfMonth.decide')
        ? '/employe-du-mois'
        : '/compte';
  return (
    // Changer d'entité recrée les pages : elles rechargent les données de la nouvelle entité.
    <Routes key={org.id}>
      <Route element={<Layout />}>
        <Route index element={<Navigate to={home} replace />} />
        <Route path="annonces" element={<RequirePerm perms={['announcements.view']}><ListPage /></RequirePerm>} />
        <Route path="annonces/nouvelle" element={<RequirePerm perms={['announcements.edit', 'announcements.publish']}><FormPage key="new" /></RequirePerm>} />
        <Route path="annonces/:id" element={<RequirePerm perms={['announcements.view']}><FormPage /></RequirePerm>} />
        <Route path="suggestions" element={<RequirePerm perms={['suggestions.use']}><SuggestionsPage /></RequirePerm>} />
        <Route path="bandeau" element={<RequirePerm perms={['ticker.view', 'ticker.manage']}><TickerPage /></RequirePerm>} />
        <Route path="videos" element={<RequirePerm perms={['videos.view']}><VideosPage /></RequirePerm>} />
        <Route path="videos/nouvelle" element={<RequirePerm perms={['videos.edit', 'videos.publish']}><VideoFormPage key="new" /></RequirePerm>} />
        <Route path="videos/:id" element={<RequirePerm perms={['videos.view']}><VideoFormPage /></RequirePerm>} />
        <Route path="presentations" element={<RequirePerm perms={['documents.view']}><PresentationsPage /></RequirePerm>} />
        <Route path="presentations/nouvelle" element={<RequirePerm perms={['documents.edit', 'documents.publish']}><PresentationFormPage key="new" /></RequirePerm>} />
        <Route path="presentations/:id" element={<RequirePerm perms={['documents.view']}><PresentationFormPage /></RequirePerm>} />
        <Route path="proverbes-idees" element={<RequirePerm perms={['inspiration.manage']}><InspirationPage /></RequirePerm>} />
        <Route path="employe-du-mois" element={<RequirePerm perms={['employeeOfMonth.propose', 'employeeOfMonth.decide']}><NominationsPage /></RequirePerm>} />
        <Route path="supervision" element={<RequirePerm perms={['screens.view', 'screens.manage']}><SupervisionPage /></RequirePerm>} />
        <Route path="ecrans" element={<RequirePerm perms={['screens.view', 'screens.manage', 'zones.manage']}><ScreensPage /></RequirePerm>} />
        <Route path="veille" element={<RequirePerm perms={['schedules.manage']}><SchedulesPage /></RequirePerm>} />
        <Route path="securite" element={<RequirePerm perms={['safety.view', 'safety.manage']}><SafetyPage /></RequirePerm>} />
        <Route path="alerte" element={<RequirePerm perms={['alerts.trigger', 'alerts.approve', 'alerts.clear']}><AlertPage /></RequirePerm>} />
        <Route path="utilisateurs" element={<RequirePerm perms={['users.manage']}><UsersPage /></RequirePerm>} />
        <Route path="roles" element={<RequirePerm perms={['roles.manage']}><RolesPage /></RequirePerm>} />
        <Route path="historique" element={<RequirePerm perms={['audit.view']}><AuditPage /></RequirePerm>} />
        <Route path="entites" element={<RequireGlobal perm="organizations.manage"><OrganizationsPage /></RequireGlobal>} />
        <Route path="compte" element={<AccountPage />} />
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
      {/* Mode présentateur : plein écran, sans le menu du back-office. */}
      <Route path="presentations/:id/presenter" element={<RequirePerm perms={['documents.view']}><PresenterPage /></RequirePerm>} />
    </Routes>
  );
}

function AdminApp() {
  const { user } = useAuth();
  if (user === undefined) return <Spinner />;
  if (user === null) return <LoginPage />;
  return (
    <OrgProvider>
      <AppRoutes />
    </OrgProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter basename="/admin">
        <AuthProvider>
          <AdminApp />
        </AuthProvider>
      </BrowserRouter>
    </I18nProvider>
  </StrictMode>,
);
