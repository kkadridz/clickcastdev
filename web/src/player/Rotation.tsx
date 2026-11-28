/**
 * Zone principale : rotation automatique des annonces, vidéos, proverbes / idées
 * du jour et employés du mois, avec fondu enchaîné.
 *
 *  - Une annonce reste affichée "durationSec" secondes.
 *  - Une vidéo est lue jusqu'au bout (avec un minuteur de secours au cas où
 *    elle se bloquerait). Seule dans la rotation, elle tourne en boucle.
 *  - Une présentation (PDF / PowerPoint) décide elle-même de sa fin : après sa
 *    dernière page (défilement automatique), ou quand on la quitte au clavier (manuel).
 *  - Si la liste change (publication, fin de validité…), la rotation continue
 *    sans revenir au début.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerContent } from '@baladna/shared';
import { DocumentSlide } from '../slides/DocumentSlide';
import { VideoSlide } from '../slides/VideoSlide';
import { IdleScreen } from './IdleScreen';
import { ItemSlide, type RotationItem } from './specialItems';

/** Durée du fondu enchaîné entre deux diapositives (cf. .slide-in/.slide-out). */
const TRANSITION_MS = 900;
/** Marge du minuteur de secours des vidéos (si l'événement "fin" n'arrive jamais). */
const VIDEO_SAFETY_MARGIN_SEC = 10;

interface Shown {
  item: RotationItem;
  /** Numéro de passage : relance les animations même si c'est le même contenu. */
  cycle: number;
}

const isVideo = (c: RotationItem): c is PlayerContent => c.kind === 'VIDEO';
const isDocument = (c: RotationItem): c is PlayerContent => c.kind === 'DOCUMENT';
/** Marge du minuteur de secours des présentations automatiques. */
const DOCUMENT_SAFETY_MARGIN_SEC = 30;
const minDuration = (c: RotationItem) => Math.max(c.durationSec, 3);

export function Rotation({ items, now }: { items: RotationItem[]; now: Date }) {
  const [cursor, setCursor] = useState({ index: 0, cycle: 0 });
  const [leaving, setLeaving] = useState<Shown | null>(null);

  // Clé qui ne change que si la liste change vraiment.
  const itemsKey = useMemo(() => items.map((i) => i.id).join(','), [items]);
  const current = items.length > 0 ? items[cursor.index % items.length]! : null;

  // Références toujours à jour, utilisées par les minuteries et la fin des vidéos.
  const state = useRef({ current, cycle: cursor.cycle, count: items.length });
  state.current = { current, cycle: cursor.cycle, count: items.length };

  /** Passe au contenu suivant, seulement si on est toujours sur le passage `fromCycle`. */
  const advance = useCallback((fromCycle: number) => {
    const { current: shown, cycle, count } = state.current;
    if (fromCycle !== cycle || !shown || count < 2) return;
    setLeaving({ item: shown, cycle });
    setCursor((c) => ({ index: (c.index + 1) % count, cycle: c.cycle + 1 }));
  }, []);

  // La liste a changé : on se recale sur le contenu en cours s'il existe toujours.
  useEffect(() => {
    setCursor((c) => {
      const i = items.findIndex((x) => x.id === state.current.current?.id);
      return { ...c, index: i >= 0 ? i : c.index % Math.max(items.length, 1) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemsKey]);

  // Minuterie : durée d'affichage (annonce) ou minuteur de secours (vidéo).
  useEffect(() => {
    if (!current || items.length < 2) return;
    // Présentation manuelle : elle se termine seule (clavier, ou inactivité prolongée).
    const doc = isDocument(current) ? current : null;
    if (doc?.advanceMode === 'MANUAL') return;
    const seconds = doc
      ? (doc.pageCount ?? 1) * Math.max(1, doc.pageSec) + DOCUMENT_SAFETY_MARGIN_SEC
      : isVideo(current)
        ? minDuration(current) + VIDEO_SAFETY_MARGIN_SEC
        : minDuration(current);
    const cycle = cursor.cycle;
    const timer = setTimeout(() => advance(cycle), seconds * 1000);
    return () => clearTimeout(timer);
    // On dépend de l'identifiant (et non de l'objet) : un rechargement du paquet
    // ne doit pas remettre à zéro la minuterie du contenu affiché.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, current?.durationSec, cursor.cycle, items.length, advance]);

  // Retire l'ancienne diapositive une fois le fondu terminé.
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), TRANSITION_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  if (!current) return <IdleScreen />;

  const cycle = cursor.cycle;
  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-900">
      {leaving && (
        <div key={`${leaving.item.id}-${leaving.cycle}`} className="slide-out absolute inset-0">
          {/* Une vidéo qui s'efface n'est pas relancée : simple fond noir. */}
          {isVideo(leaving.item) || isDocument(leaving.item) ? (
            <div className="absolute inset-0 bg-black" />
          ) : (
            <ItemSlide item={leaving.item} slotKey={`${leaving.item.id}-${leaving.cycle}`} now={now} />
          )}
        </div>
      )}
      <div key={`${current.id}-${cycle}`} className="slide-in absolute inset-0">
        {isVideo(current) ? (
          <VideoSlide content={current} loop={items.length === 1} onEnded={() => advance(cycle)} />
        ) : isDocument(current) ? (
          <DocumentSlide content={current} loop={items.length === 1} onDone={() => advance(cycle)} />
        ) : (
          <ItemSlide item={current} slotKey={`${current.id}-${cycle}`} now={now} />
        )}
      </div>

      {/* Barre de progression du contenu en cours */}
      {items.length > 1 && !isDocument(current) && (
        <div className="absolute inset-x-0 bottom-0 h-2 bg-black/20">
          <div
            key={`${current.id}-${cycle}`}
            className="h-full origin-left bg-white/70"
            style={{ animation: `progress ${minDuration(current)}s linear both` }}
          />
        </div>
      )}
    </div>
  );
}
