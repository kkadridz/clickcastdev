/**
 * Back-office RH – point d'entrée.
 * Toutes les pages sont sous /admin/ (ex. /admin/annonces).
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import '@fontsource-variable/cairo';
import '../styles.css';
import { AlertPage } from './alerts/AlertPage';
import { FormPage } from './announcements/FormPage';
import { ScreensPage } from './screens/ScreensPage';
import { ListPage } from './announcements/ListPage';
import { AuthProvider, useAuth } from './auth';
import { Layout } from './Layout';
import { LoginPage } from './LoginPage';
import { TickerPage } from './ticker/TickerPage';
import { Spinner } from './ui';
import { VideoFormPage } from './videos/VideoFormPage';
import { VideosPage } from './videos/VideosPage';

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
        <Route path="alerte" element={<AlertPage />} />
        <Route path="*" element={<Navigate to="/annonces" replace />} />
      </Route>
    </Routes>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename="/admin">
      <AuthProvider>
        <AdminApp />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
