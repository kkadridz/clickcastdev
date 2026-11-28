/**
 * Mode présentateur : la présentation en plein écran, dans son cadre Baladna ClickCast,
 * pour une réunion ou une formation (ordinateur branché sur un vidéoprojecteur ou une TV).
 *
 * Clavier : → ↓ Espace = page suivante · ← ↑ = page précédente · Début / Fin ·
 * P = pause / reprise du défilement automatique · F = plein écran · Échap = quitter.
 * Avec une télécommande de présentation (« clicker »), les boutons envoient ces mêmes touches.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Maximize2, X } from 'lucide-react';
import type { ContentDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { Stage } from '../../player/Stage';
import { DocumentSlide } from '../../slides/DocumentSlide';
import { useT } from '../i18n';
import { Alert, Spinner } from '../ui';

export function PresenterPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useT();
  const [content, setContent] = useState<ContentDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showBar, setShowBar] = useState(true);

  useEffect(() => {
    api<ContentDto>(`/contents/${id}`)
      .then(setContent)
      .catch((err) => setError(err instanceof ApiError ? err.message : t('Chargement impossible')));
  }, [id, t]);

  const leave = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    navigate(`/presentations`);
  };
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.().catch(() => {});
  };

  // F : plein écran · Échap (hors plein écran) : quitter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'f' || e.key === 'F') fullscreen();
      else if (e.key === 'Escape' && !document.fullscreenElement) leave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La barre du haut et la souris disparaissent après 3 s d'immobilité.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setShowBar(true);
      clearTimeout(timer);
      timer = setTimeout(() => setShowBar(false), 3000);
    };
    wake();
    window.addEventListener('mousemove', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('mousemove', wake);
    };
  }, []);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!content) return <Spinner />;
  if (content.document?.status !== 'READY') return <Alert kind="info">{t('Le fichier est encore en préparation : réessayez dans un instant.')}</Alert>;

  return (
    <div className="fixed inset-0 z-[200] bg-black" style={{ cursor: showBar ? 'default' : 'none' }}>
      <Stage>
        <DocumentSlide content={{ ...content, persons: [] }} presenter loop />
      </Stage>
      <div className={`fixed top-3 end-3 z-[210] flex gap-2 transition-opacity duration-300 ${showBar ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        <button type="button" onClick={fullscreen} className="inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-black/80" title={t('Plein écran (touche F)')}>
          <Maximize2 className="size-4" /> {t('Plein écran')}
        </button>
        <button type="button" onClick={leave} className="inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-black/80" title={t('Quitter (Échap)')}>
          <X className="size-4" /> {t('Quitter')}
        </button>
      </div>
    </div>
  );
}
