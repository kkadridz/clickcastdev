/**
 * Lecteur d'affichage : assemble l'en-tête, la rotation, le bandeau et l'alerte.
 *
 * Trois situations :
 *  - écran non appairé  → affichage du code d'appairage ;
 *  - écran appairé      → affichage du contenu de sa zone (temps réel, hors ligne) ;
 *  - aperçu back-office → /player/?org=<entité>&preview=all ou ?preview=<zone>[&pending=1]
 *    (contenu d'une zone, avec la session RH, sans appairage).
 *
 * Paramètre de test : /player/?type=EVENT (ou VIDEO, DOCUMENT, INSPIRATION, EMPLOYEE) n'affiche que ce type.
 *
 * Mise en veille : hors des plages d'allumage du planning de l'écran, écran
 * noir (rien n'est lu). L'heure prise en compte est celle du mini PC.
 *
 * Présentation « uniquement la présentation » (priorité absolue) : tant qu'elle est
 * diffusée, l'écran n'affiche qu'elle, en plein écran (ni annonces, ni en-tête, ni bandeau).
 * Ordre de priorité : veille > alerte urgente > logo seul > présentation exclusive > affichage normal.
 */
import { useEffect, useMemo } from 'react';
import { Eye } from 'lucide-react';
import { ANNOUNCEMENT_TYPES, isAwake, type AnnouncementType } from '@baladna/shared';
import { AlertOverlay } from '../slides/AlertOverlay';
import { Header, HEADER_HEIGHT } from './Header';
import { useAlertSound } from './useAlertSound';
import { IdleScreen } from './IdleScreen';
import { BlockedScreen, PairingScreen } from './PairingScreen';
import { Rotation } from './Rotation';
import { buildRotation, InspirationProvider } from './specialItems';
import { useScreenSession } from './session';
import { Stage, STAGE_HEIGHT } from './Stage';
import { Ticker, TICKER_HEIGHT } from './Ticker';
import { isActive, useNow } from './useNow';
import { reportLogoMode, reportSleeping, usePairingSocket, useSnapshot, type SnapshotSource } from './useSnapshot';
import { LogoScreen, useLogoMode } from './LogoMode';

const params = new URLSearchParams(window.location.search);
const typeFilter = params.get('type') as AnnouncementType | 'VIDEO' | 'DOCUMENT' | 'INSPIRATION' | 'EMPLOYEE' | null;
const onlyType =
  typeFilter && (['VIDEO', 'DOCUMENT', 'INSPIRATION', 'EMPLOYEE'].includes(typeFilter) || ANNOUNCEMENT_TYPES.includes(typeFilter as AnnouncementType))
    ? typeFilter
    : null;
const preview = params.get('preview');
const previewQuery = preview
  ? new URLSearchParams({ zone: preview, org: params.get('org') ?? '', pending: params.get('pending') ?? '0' }).toString()
  : null;

export function PlayerApp() {
  return previewQuery ? <Display source={{ kind: 'preview', query: previewQuery }} preview /> : <PairedPlayer />;
}

/** Écran réel : appairage puis affichage. */
function PairedPlayer() {
  const { token, session, refresh, reset } = useScreenSession();
  usePairingSocket(token, session.state === 'pairing', refresh);

  const source = useMemo<SnapshotSource | null>(
    () => (token && session.state === 'active' ? { kind: 'screen', token, onUnauthorized: reset, onScreenUpdated: refresh } : null),
    [token, session.state, reset, refresh],
  );

  if (session.state === 'blocked') {
    return (
      <Stage>
        <BlockedScreen ip={session.ip} />
      </Stage>
    );
  }
  if (session.state === 'pairing') {
    return (
      <Stage>
        <PairingScreen code={session.code} expiresAt={session.expiresAt} />
      </Stage>
    );
  }
  if (!source) {
    return (
      <Stage>
        <IdleScreen />
      </Stage>
    );
  }
  return <Display source={source} />;
}

/** Affichage du contenu (écran appairé ou aperçu). */
function Display({ source, preview = false }: { source: SnapshotSource; preview?: boolean }) {
  const { snapshot, online } = useSnapshot(source);
  // Recalcul chaque minute de ce qui doit être affiché (dates de début/fin).
  const now = useNow(60_000);

  // Rotation : annonces et vidéos actives, employés du mois, et proverbes / idées intercalés.
  const items = useMemo(() => {
    const contents =
      onlyType === 'INSPIRATION' || onlyType === 'EMPLOYEE'
        ? []
        : (snapshot?.contents ?? [])
            .filter((c) => !onlyType || (onlyType === 'VIDEO' || onlyType === 'DOCUMENT' ? c.kind === onlyType : c.type === onlyType))
            .filter((c) => isActive(now, c.startAt, c.endAt));
    const showSpecial = (kind: 'INSPIRATION' | 'EMPLOYEE') => !onlyType || onlyType === kind;
    return buildRotation(
      contents,
      showSpecial('EMPLOYEE') ? (snapshot?.employeesOfMonth ?? []) : [],
      showSpecial('INSPIRATION') ? (snapshot?.inspiration ?? null) : null,
    );
  }, [snapshot, now]);
  // Présentations en priorité absolue : elles remplacent tout le reste (l'une après l'autre s'il y en a plusieurs).
  const exclusive = useMemo(
    () =>
      (snapshot?.contents ?? []).filter(
        (c) => c.kind === 'DOCUMENT' && c.displayMode === 'EXCLUSIVE' && isActive(now, c.startAt, c.endAt),
      ),
    [snapshot, now],
  );
  const ticker = useMemo(
    () => (snapshot?.ticker ?? []).filter((m) => isActive(now, m.startAt, m.endAt)),
    [snapshot, now],
  );
  // Bandeau retiré complètement par les RH pour l'entité (absent des anciens caches = affiché).
  const tickerShown = snapshot?.tickerEnabled !== false;

  // Mise en veille planifiée (jamais en aperçu). Une alerte urgente réveille l'écran.
  const sleeping = !preview && !isAwake(snapshot?.sleep, now);
  useEffect(() => reportSleeping(sleeping), [sleeping]);

  // Son de l'alerte (répété en boucle) ; muet dans l'aperçu du back-office.
  const soundBlocked = useAlertSound(snapshot?.alert, !preview);

  // « Logo seul » : touche L du clavier de l'écran (signalé à la supervision).
  const logoMode = useLogoMode();
  useEffect(() => reportLogoMode(logoMode), [logoMode]);

  if (sleeping && !snapshot?.alert) {
    // Écran noir : rien n'est affiché ni lu (vidéos arrêtées).
    return <div className="fixed inset-0 bg-black" aria-label="Écran en veille" />;
  }

  // Logo seul (sauf alerte urgente, qui passe toujours devant) : rien d'autre n'est affiché ni lu.
  if (logoMode && !snapshot?.alert) {
    return (
      <Stage>
        <LogoScreen />
      </Stage>
    );
  }

  const previewBadge = preview && (
    <div className="absolute top-40 right-8 z-40 flex items-center gap-3 rounded-full bg-black/70 px-6 py-3 text-2xl font-bold text-white">
      <Eye className="size-7" /> APERÇU
    </div>
  );

  if (exclusive.length > 0) {
    return (
      <Stage>
        <Rotation items={exclusive} now={now} />
        {snapshot?.alert && <AlertOverlay alert={snapshot.alert} soundBlocked={soundBlocked} />}
        {previewBadge}
      </Stage>
    );
  }

  return (
    <Stage>
      <div className="flex h-full flex-col">
        <Header online={online} safety={snapshot?.safety ?? null} />
        {/* Bandeau désactivé pour l'entité : la zone principale prend sa place. */}
        <main className="relative" style={{ height: STAGE_HEIGHT - HEADER_HEIGHT - (tickerShown ? TICKER_HEIGHT : 0) }}>
          <InspirationProvider data={snapshot?.inspiration ?? null}>
            <Rotation items={items} now={now} />
          </InspirationProvider>
        </main>
        {tickerShown && <Ticker messages={ticker} />}
      </div>
      {/* L'alerte urgente recouvre tout l'écran. */}
      {snapshot?.alert && <AlertOverlay alert={snapshot.alert} soundBlocked={soundBlocked} />}
      {previewBadge}
    </Stage>
  );
}
