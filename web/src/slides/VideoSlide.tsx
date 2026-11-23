/**
 * Diapositive vidéo : lecture plein cadre, sans son par défaut.
 *
 *  - fin de la vidéo → onEnded (la rotation passe à la suite) ;
 *  - si le navigateur refuse la lecture AVEC son (règle anti-lecture
 *    automatique), on relance sans son plutôt que de rester bloqué ;
 *  - vidéo illisible → on passe à la suite après 3 secondes.
 */
import { useEffect, useRef } from 'react';
import type { PlayerContent } from '@baladna/shared';

const SKIP_ON_ERROR_MS = 3000;

export function VideoSlide({
  content,
  onEnded,
  loop = false,
}: {
  content: PlayerContent;
  onEnded?: () => void;
  /** Vidéo seule dans la rotation : elle tourne en boucle. */
  loop?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let skipTimer: ReturnType<typeof setTimeout> | undefined;
    const skip = () => {
      skipTimer = setTimeout(() => onEndedRef.current?.(), SKIP_ON_ERROR_MS);
    };

    // L'attribut "muted" de React n'est pas fiable : on le règle directement.
    video.muted = content.muted;
    video.play().catch(() => {
      video.muted = true;
      video.play().catch(skip);
    });
    video.addEventListener('error', skip);
    return () => {
      clearTimeout(skipTimer);
      video.removeEventListener('error', skip);
    };
  }, [content.id, content.muted, content.videoUrl]);

  if (!content.videoUrl) return <div className="absolute inset-0 bg-black" />;

  return (
    <div className="absolute inset-0 bg-black">
      <video
        ref={ref}
        src={content.videoUrl}
        className="h-full w-full object-contain"
        playsInline
        preload="auto"
        loop={loop}
        onEnded={() => onEndedRef.current?.()}
      />
    </div>
  );
}
