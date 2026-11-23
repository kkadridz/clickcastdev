/**
 * Back-office RH – point d'entrée.
 * Toutes les pages sont sous /admin/ (ex. /admin/annonces).
 */
import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import '@fontsource-variable/cairo';
import '../styles.css';
import type { Role } from '@baladna/shared';
import { AccountPage } from './account/AccountPage';
import { AlertPage } from './alerts/AlertPage';
import { FormPage } from './announcements/FormPage';
import { ListPage } from './announcements/ListPage';
import { AuditPage } from './audit/AuditPage';
import { AuthProvider, useAuth } from './auth';
import { I18nProvider } from './i18n';
import { Layout } from './Layout';
import { LoginPage } from './LoginPage';
import { SafetyPage } from './safety/SafetyPage';
import { SchedulesPage } from './schedules/SchedulesPage';
import { ScreensPage } from './screens/ScreensPage';
import { TickerPage } from './ticker/TickerPage';
import { Spinner } from './ui';
import { UsersPage } from './users/UsersPage';
import { VideoFormPage } from './videos/VideoFormPage';
import { VideosPage } from './videos/VideosPage';

/** Page réservée à certains rôles (sinon retour aux annonces). */
function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth();
  return user && roles.includes(user.role) ? children : <Navigate to="/annonces" replace />;
}

function AdminApp() {
  const { user } = useAuth();
  if (user === undefined) return <Spinner />;
  if (user === null) return <LoginPage />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Navigate to="/annonces" replace />} />
        <Route path="annonces" element={<ListPage />} />
        <Route path="annonces/nouvelle" element={<FormPage key="new" />} />
        <Route path="annonces/:id" element={<FormPage />} />
        <Route path="bandeau" element={<TickerPage />} />
        <Route path="videos" element={<VideosPage />} />
        <Route path="videos/nouvelle" element={<VideoFormPage key="new" />} />
        <Route path="videos/:id" element={<VideoFormPage />} />
        <Route path="ecrans" element={<ScreensPage />} />
        <Route path="securite" element={<SafetyPage />} />
        <Route path="alerte" element={<AlertPage />} />
        <Route path="compte" element={<AccountPage />} />
        <Route path="veille" element={<RequireRole roles={['ADMIN']}><SchedulesPage /></RequireRole>} />
        <Route path="utilisateurs" element={<RequireRole roles={['ADMIN']}><UsersPage /></RequireRole>} />
        <Route path="historique" element={<RequireRole roles={['ADMIN', 'VALIDATOR']}><AuditPage /></RequireRole>} />
        <Route path="*" element={<Navigate to="/annonces" replace />} />
      </Route>
    </Routes>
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
