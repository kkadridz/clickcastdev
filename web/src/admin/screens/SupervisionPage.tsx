/**
 * Centre de supervision des écrans (« monitoring »).
 *
 *  - Bandeau « salle de contrôle » : jauge de disponibilité, compteurs (en ligne, en veille,
 *    logo seul, hors ligne), disponibilité moyenne sur 24 h, horloge et voyant « En direct ».
 *  - Alerte rouge si des écrans sont hors ligne (le plus ancien d'abord).
 *  - Recherche, filtres par état et par area, vue Cartes ou Liste.
 *  - Une carte par écran : état (couleur + icône + libellé), lieu, dernier signal, adresse IP,
 *    résolution, version, et une frise des coupures sur les dernières 24 h avec le % de disponibilité.
 *  - Répartition par area / zone / emplacement, et historique des déconnexions (30 jours).
 *  - Mode « mur d'écrans » : la page passe en plein écran sombre, pour un écran de contrôle.
 *
 * Mise à jour en direct (événements temps réel) et rafraîchissement automatique toutes les 20 s.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Activity,
  AlertTriangle,
  Clock,
  Eye,
  LayoutGrid,
  List,
  MapPin,
  Maximize2,
  Minimize2,
  MonitorSmartphone,
  Moon,
  Search,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ADMIN_EVENTS, type ScreenDto, type ScreenOutageDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { useAdminEvent } from '../realtime';
import { Alert, Card, Spinner, inputClass } from '../ui';
import { OutageHistoryCard } from './OutageHistory';
import { previewUrl } from './PlacesCard';

const REFRESH_MS = 20_000;
const DAY_MS = 24 * 3600_000;

type State = 'online' | 'logo' | 'sleeping' | 'offline';
const stateOf = (s: ScreenDto): State => (!s.online ? 'offline' : s.sleeping ? 'sleeping' : s.logoMode ? 'logo' : 'online');

// Couleurs d'état : toujours accompagnées d'une icône et d'un libellé (jamais la couleur seule).
const STATE_STYLE: Record<State, { dot: string; bar: string; text: string; textDark: string; ring: string; glow: string; icon: typeof Wifi; label: string }> = {
  online: { dot: 'bg-emerald-500', bar: 'bg-emerald-500', text: 'text-emerald-700', textDark: 'text-emerald-300', ring: 'ring-emerald-500/30', glow: 'from-emerald-400/25', icon: Wifi, label: 'En ligne' },
  logo: { dot: 'bg-amber-500', bar: 'bg-amber-500', text: 'text-amber-700', textDark: 'text-amber-300', ring: 'ring-amber-500/30', glow: 'from-amber-400/25', icon: Sparkles, label: 'Logo seul' },
  sleeping: { dot: 'bg-indigo-500', bar: 'bg-indigo-500', text: 'text-indigo-700', textDark: 'text-indigo-300', ring: 'ring-indigo-500/30', glow: 'from-indigo-400/25', icon: Moon, label: 'En veille' },
  offline: { dot: 'bg-red-500', bar: 'bg-red-500', text: 'text-red-700', textDark: 'text-red-300', ring: 'ring-red-500/40', glow: 'from-red-500/30', icon: WifiOff, label: 'Hors ligne' },
};
const STATES: State[] = ['online', 'logo', 'sleeping', 'offline'];
type Filter = 'all' | State;

interface Group {
  key: string;
  name: string;
  counts: Record<State, number>;
  total: number;
}
const emptyCounts = (): Record<State, number> => ({ online: 0, logo: 0, sleeping: 0, offline: 0 });

function groupBy(screens: ScreenDto[], keyOf: (s: ScreenDto) => string | null, fallback: string): Group[] {
  const map = new Map<string, Group>();
  for (const s of screens) {
    const name = keyOf(s) ?? fallback;
    const g = map.get(name) ?? { key: name, name, counts: emptyCounts(), total: 0 };
    g.counts[stateOf(s)]++;
    g.total++;
    map.set(name, g);
  }
  return [...map.values()].sort((a, b) => b.counts.offline - a.counts.offline || a.name.localeCompare(b.name));
}

/** Coupures d'un écran sur les dernières 24 h : intervalles [début, fin] en ms et % de disponibilité. */
interface Uptime {
  spans: Array<[number, number]>;
  percent: number;
}
function uptimeOf(screen: ScreenDto, outages: ScreenOutageDto[], now: number): Uptime {
  const from = Math.max(now - DAY_MS, new Date(screen.createdAt).getTime());
  const window = Math.max(1, now - from);
  const spans: Array<[number, number]> = [];
  let down = 0;
  for (const o of outages) {
    if (o.screen.id !== screen.id) continue;
    const a = Math.max(from, new Date(o.startedAt).getTime());
    const b = Math.min(now, o.endedAt ? new Date(o.endedAt).getTime() : now);
    if (b <= a) continue;
    spans.push([a, b]);
    down += b - a;
  }
  return { spans, percent: Math.max(0, Math.min(100, ((window - down) / window) * 100)) };
}

export function SupervisionPage() {
  const { t, locale, fmtDate } = useT();
  const { org } = useOrg();
  const [screens, setScreens] = useState<ScreenDto[] | null>(null);
  const [outages, setOutages] = useState<ScreenOutageDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number>(Date.now());
  const [now, setNow] = useState(Date.now());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [area, setArea] = useState('');
  const [view, setView] = useState<'cards' | 'list'>('cards');
  const [wall, setWall] = useState(false);
  const wallRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const [list, out] = await Promise.all([api<ScreenDto[]>('/screens'), api<ScreenOutageDto[]>('/screens/outages?days=1').catch(() => [])]);
      setScreens(list);
      setOutages(out);
      setUpdatedAt(Date.now());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Chargement impossible'));
    }
  }, [t]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, org.id]);
  useAdminEvent(ADMIN_EVENTS.screensChanged, load);
  // Horloge et « il y a X min » : chaque seconde.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Mode « mur d'écrans » : plein écran du navigateur (Échap pour sortir).
  useEffect(() => {
    const onChange = () => setWall(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggleWall = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (wallRef.current?.requestFullscreen) void wallRef.current.requestFullscreen().catch(() => setWall((w) => !w));
    else setWall((w) => !w);
  };

  /** Durée écoulée lisible : « à l'instant », « il y a 3 min », « il y a 2 h ». */
  const since = (iso: string | null) => {
    if (!iso) return t('jamais vu');
    const sec = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (sec < 60) return t('à l’instant');
    if (sec < 3600) return rtf.format(-Math.round(sec / 60), 'minute');
    if (sec < 86400) return rtf.format(-Math.round(sec / 3600), 'hour');
    return rtf.format(-Math.round(sec / 86400), 'day');
  };

  const data = useMemo(() => {
    const list = screens ?? [];
    const counts = emptyCounts();
    for (const s of list) counts[stateOf(s)]++;
    const uptime = new Map(list.map((s) => [s.id, uptimeOf(s, outages, now)]));
    const avgUptime = list.length ? [...uptime.values()].reduce((a, u) => a + u.percent, 0) / list.length : null;
    return {
      total: list.length,
      counts,
      uptime,
      avgUptime,
      responding: list.length ? Math.round(((list.length - counts.offline) / list.length) * 100) : 0,
      areas: [...new Set(list.map((s) => s.area?.name).filter((n): n is string => !!n))].sort(),
      offline: list.filter((s) => !s.online).sort((a, b) => (a.lastSeenAt ?? '').localeCompare(b.lastSeenAt ?? '')),
      byArea: groupBy(list, (s) => s.area?.name ?? null, t('Sans area')),
      byZone: groupBy(list, (s) => (s.zone ? [s.area?.name, s.zone.name].filter(Boolean).join(' › ') : null), t('Sans zone')),
      byLocation: groupBy(list, (s) => (s.location ? `${s.zone?.name ?? ''} › ${s.location.name}` : null), t('Emplacement non précisé')),
    };
    // « now » change chaque seconde : on ne recalcule la disponibilité qu'à chaque chargement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screens, outages, updatedAt, t]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const order: Record<State, number> = { offline: 0, logo: 1, sleeping: 2, online: 3 };
    return (screens ?? [])
      .filter((s) => filter === 'all' || stateOf(s) === filter)
      .filter((s) => !area || s.area?.name === area)
      .filter((s) => !q || [s.name, s.area?.name, s.zone?.name, s.location?.name, s.ipAddress].filter(Boolean).join(' ').toLowerCase().includes(q))
      .sort((a, b) => order[stateOf(a)] - order[stateOf(b)] || a.name.localeCompare(b.name));
  }, [screens, filter, area, query]);

  if (error && !screens) return <Alert kind="error">{error}</Alert>;
  if (!screens) return <Spinner />;

  const placeOf = (s: ScreenDto) => [s.area?.name, s.zone?.name, s.location?.name].filter(Boolean).join(' › ') || t('Sans zone');

  return (
    <div
      ref={wallRef}
      className={cn(wall ? 'fixed inset-0 z-[100] overflow-y-auto bg-slate-950 p-6' : 'mx-auto max-w-7xl', 'space-y-6')}
    >
      {/* ============ Bandeau « salle de contrôle » ============ */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-[#2a0a0c] p-6 text-white shadow-xl ring-1 ring-white/10">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(rgb(255 255 255) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255) 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-3 text-2xl font-bold">
              <Activity className="size-7 text-[#f2c691]" /> {t('Centre de supervision')}
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              {org.name} · {t('{n} écran(s) associé(s)', { n: data.total })}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-emerald-400" />
              </span>
              {t('En direct')} · {t('mis à jour {when}', { when: since(new Date(updatedAt).toISOString()) })}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono text-lg font-semibold tabular-nums" dir="ltr">
              <Clock className="size-4 text-slate-400" />
              {new Date(now).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
            <button
              type="button"
              onClick={toggleWall}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold hover:bg-white/20"
              title={t('Afficher la supervision en plein écran, pour un écran de contrôle (Échap pour sortir)')}
            >
              {wall ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              {wall ? t('Quitter le mur d’écrans') : t('Mur d’écrans')}
            </button>
          </div>
        </div>

        {data.total === 0 ? (
          <div className="relative py-10 text-center text-sm text-slate-400">
            <MonitorSmartphone className="mx-auto size-10 text-slate-600" />
            <p className="mt-2">{t('Aucun écran associé pour le moment.')}</p>
          </div>
        ) : (
          <div className="relative mt-6 grid items-center gap-6 lg:grid-cols-[auto_1fr]">
            <HealthRing percent={data.responding} counts={data.counts} total={data.total} />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {(['online', 'logo', 'sleeping', 'offline'] as State[]).map((st) => {
                const S = STATE_STYLE[st];
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilter(filter === st ? 'all' : st)}
                    aria-pressed={filter === st}
                    className={cn(
                      'rounded-xl bg-white/5 p-4 text-start ring-1 ring-white/10 transition hover:bg-white/10',
                      filter === st && 'bg-white/15 ring-white/40',
                      st === 'offline' && data.counts.offline > 0 && 'bg-red-500/15 ring-red-400/50',
                    )}
                  >
                    <div className={cn('flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase', S.textDark)}>
                      <S.icon className="size-4" /> {t(S.label)}
                    </div>
                    <div className="mt-1 text-4xl font-extrabold tabular-nums">{data.counts[st]}</div>
                    <div className="text-xs text-slate-400">{t('{p} % des écrans', { p: Math.round((data.counts[st] / data.total) * 100) })}</div>
                  </button>
                );
              })}
              <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
                <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#f2c691] uppercase">
                  <Activity className="size-4" /> {t('Disponibilité 24 h')}
                </div>
                <div className="mt-1 text-4xl font-extrabold tabular-nums">{data.avgUptime === null ? '—' : `${data.avgUptime.toFixed(1)} %`}</div>
                <div className="text-xs text-slate-400">{t('moyenne de tous les écrans')}</div>
              </div>
            </div>
          </div>
        )}
      </section>

      {data.total > 0 && (
        <>
          {/* ============ Alerte : écrans hors ligne ============ */}
          {data.offline.length > 0 && (
            <div className={cn('flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3 shadow-sm', wall ? 'border-red-500/50 bg-red-500/15 text-red-100' : 'border-red-300 bg-red-50 text-red-900')}>
              <AlertTriangle className="size-5 shrink-0 text-red-600" />
              <p className="text-sm font-semibold">{t('{n} écran(s) hors ligne', { n: data.offline.length })}</p>
              <p className="text-sm">
                {data.offline
                  .slice(0, 4)
                  .map((s) => `${s.name} (${since(s.lastSeenAt)})`)
                  .join(' · ')}
                {data.offline.length > 4 && ` · +${data.offline.length - 4}`}
              </p>
              <button type="button" onClick={() => setFilter('offline')} className={cn('ms-auto text-sm font-semibold underline-offset-2 hover:underline', wall ? 'text-red-200' : 'text-red-700')}>
                {t('Voir uniquement ces écrans')}
              </button>
            </div>
          )}

          {/* ============ Barre d'outils ============ */}
          <div className={cn('flex flex-wrap items-center gap-3', wall && 'text-white')}>
            <label className="relative block w-full max-w-xs">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Rechercher un écran, un lieu, une IP…')} aria-label={t('Rechercher un écran, un lieu, une IP…')} className={cn(inputClass(), 'ps-9')} />
            </label>
            <div className={cn('flex flex-wrap gap-1 rounded-lg p-1', wall ? 'bg-white/10' : 'bg-slate-200/70')} role="group" aria-label={t('État')}>
              {(['all', ...STATES] as Filter[]).map((f) => {
                const n = f === 'all' ? data.total : data.counts[f];
                return (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium',
                      filter === f ? 'bg-white text-slate-900 shadow-xs' : wall ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900',
                    )}
                  >
                    {f !== 'all' && <span className={cn('size-2 rounded-full', STATE_STYLE[f].dot)} />}
                    {f === 'all' ? t('Tous') : t(STATE_STYLE[f].label)}
                    <span className="text-xs text-slate-400 tabular-nums">{n}</span>
                  </button>
                );
              })}
            </div>
            {data.areas.length > 0 && (
              <select value={area} onChange={(e) => setArea(e.target.value)} aria-label={t('Area')} className={cn(inputClass(), 'max-w-64')} style={{ width: 'auto' }}>
                <option value="">{t('Toutes les areas')}</option>
                {data.areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            )}
            <div className={cn('ms-auto flex gap-1 rounded-lg p-1', wall ? 'bg-white/10' : 'bg-slate-200/70')} role="group" aria-label={t('Affichage')}>
              {(
                [
                  { v: 'cards', icon: LayoutGrid, label: 'Cartes' },
                  { v: 'list', icon: List, label: 'Liste' },
                ] as const
              ).map((o) => (
                <button
                  key={o.v}
                  type="button"
                  aria-pressed={view === o.v}
                  onClick={() => setView(o.v)}
                  title={t(o.label)}
                  className={cn('rounded-md p-1.5', view === o.v ? 'bg-white text-slate-900 shadow-xs' : wall ? 'text-slate-300 hover:text-white' : 'text-slate-500 hover:text-slate-900')}
                >
                  <o.icon className="size-4" />
                </button>
              ))}
            </div>
          </div>

          {/* ============ Écrans ============ */}
          {visible.length === 0 ? (
            <p className={cn('rounded-xl border border-dashed p-10 text-center text-sm', wall ? 'border-white/20 text-slate-400' : 'border-slate-300 text-slate-500')}>{t('Aucun écran ne correspond à ces filtres.')}</p>
          ) : view === 'cards' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {visible.map((s) => (
                <ScreenCard key={s.id} screen={s} place={placeOf(s)} uptime={data.uptime.get(s.id)!} since={since} now={now} dark={wall} orgId={org.id} fmtDate={fmtDate} />
              ))}
            </div>
          ) : (
            <ScreenList screens={visible} placeOf={placeOf} uptime={data.uptime} since={since} now={now} />
          )}

          {!wall && (
            <>
              <div className="grid gap-6 lg:grid-cols-3">
                <BreakdownCard title={t('Par area')} groups={data.byArea} />
                <BreakdownCard title={t('Par zone')} groups={data.byZone} />
                <BreakdownCard title={t('Par emplacement exact')} groups={data.byLocation} />
              </div>
              <OutageHistoryCard screens={screens} />
              <p className="text-center text-sm">
                <Link to="/ecrans" className="font-semibold text-brand hover:underline">
                  {t('Gérer les écrans et zones')}
                </Link>
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

// =====================================================================
// Éléments
// =====================================================================

/** Anneau : part des écrans qui répondent, segmenté par état. */
function HealthRing({ percent, counts, total }: { percent: number; counts: Record<State, number>; total: number }) {
  const { t } = useT();
  const R = 70;
  const C = 2 * Math.PI * R;
  const GAP = total > 1 ? 4 : 0;
  let offset = 0;
  const colors: Record<State, string> = { online: '#10b981', logo: '#f59e0b', sleeping: '#6366f1', offline: '#ef4444' };
  const segments = STATES.filter((st) => counts[st] > 0).map((st) => {
    const len = (counts[st] / total) * C;
    const seg = { st, dash: Math.max(0, len - GAP), offset };
    offset += len;
    return seg;
  });
  const tone = percent >= 95 ? 'text-emerald-300' : percent >= 80 ? 'text-amber-300' : 'text-red-300';
  return (
    <div className="relative mx-auto size-48" role="img" aria-label={t('{p} % des écrans répondent', { p: percent })}>
      <svg viewBox="0 0 180 180" className="size-full -rotate-90">
        <circle cx="90" cy="90" r={R} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="14" />
        {segments.map((s) => (
          <circle
            key={s.st}
            cx="90"
            cy="90"
            r={R}
            fill="none"
            stroke={colors[s.st]}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${s.dash} ${C}`}
            strokeDashoffset={-s.offset}
            style={{ filter: `drop-shadow(0 0 6px ${colors[s.st]}88)`, transition: 'stroke-dasharray 0.6s ease' }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn('text-4xl font-extrabold tabular-nums', tone)}>{percent} %</span>
        <span className="mt-0.5 max-w-28 text-center text-[11px] leading-tight text-slate-400">{t('des écrans répondent')}</span>
      </div>
    </div>
  );
}

/** Frise des 24 dernières heures : vert = connecté, rouge = coupure. */
function UptimeStrip({ uptime, now, dark }: { uptime: Uptime; now: number; dark?: boolean }) {
  const { t, fmtDate } = useT();
  const from = now - DAY_MS;
  return (
    <div>
      <div className={cn('flex items-center justify-between text-[11px]', dark ? 'text-slate-400' : 'text-slate-500')}>
        <span>{t('24 dernières heures')}</span>
        <span className={cn('font-semibold tabular-nums', uptime.percent >= 99 ? (dark ? 'text-emerald-300' : 'text-emerald-700') : uptime.percent >= 90 ? (dark ? 'text-amber-300' : 'text-amber-700') : dark ? 'text-red-300' : 'text-red-700')}>
          {t('{p} % disponible', { p: uptime.percent.toFixed(uptime.percent === 100 ? 0 : 1) })}
        </span>
      </div>
      <div className={cn('relative mt-1 h-2 overflow-hidden rounded-full', dark ? 'bg-emerald-500/60' : 'bg-emerald-400')}>
        {uptime.spans.map(([a, b], i) => (
          <span
            key={i}
            className="absolute inset-y-0 bg-red-500"
            style={{ insetInlineStart: `${((a - from) / DAY_MS) * 100}%`, width: `max(3px, ${((b - a) / DAY_MS) * 100}%)` }}
            title={`${t('Coupure')} : ${fmtDate(new Date(a).toISOString(), { hour: '2-digit', minute: '2-digit' })} → ${fmtDate(new Date(b).toISOString(), { hour: '2-digit', minute: '2-digit' })}`}
          />
        ))}
      </div>
    </div>
  );
}

function StatePill({ state, dark }: { state: State; dark?: boolean }) {
  const { t } = useT();
  const S = STATE_STYLE[state];
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1', S.ring, dark ? cn('bg-white/5', S.textDark) : cn('bg-white', S.text))}>
      <span className="relative flex size-2">
        {state !== 'offline' && <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-60', S.dot)} />}
        <span className={cn('relative inline-flex size-2 rounded-full', S.dot)} />
      </span>
      <S.icon className="size-3.5" /> {t(S.label)}
    </span>
  );
}

/**
 * Petite Smart TV dessinée (écran plat 16:9 à bord fin, deux pieds, voyant) ; l'image
 * à l'écran montre l'état : diffusion, logo seul, veille ou « pas de signal ».
 */
function SmartTv({ state }: { state: State }) {
  const led: Record<State, string> = { online: '#34d399', logo: '#fbbf24', sleeping: '#818cf8', offline: '#f87171' };
  return (
    <div className="relative h-[52px] w-[84px] shrink-0" aria-hidden>
      <svg viewBox="0 0 84 52" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="tv-frame" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3f4654" />
            <stop offset="1" stopColor="#11151c" />
          </linearGradient>
        </defs>
        {/* Pieds */}
        <path d="M18 43 L14 50 L20 50 L23 43 Z" fill="#2b313b" />
        <path d="M66 43 L70 50 L64 50 L61 43 Z" fill="#2b313b" />
        {/* Cadre ultra-fin */}
        <rect x="1" y="1" width="82" height="44" rx="2.5" fill="url(#tv-frame)" />
        <rect x="2.5" y="2.5" width="79" height="40" rx="1" fill="#05070a" />
        {/* Barre inférieure avec logo et voyant */}
        <rect x="38" y="43.2" width="8" height="1" rx="0.5" fill="#6b7280" />
        <circle cx="76" cy="43.8" r="0.9" fill={led[state]} />
      </svg>
      {/* Image à l'écran (zone intérieure du cadre) */}
      <div className="absolute overflow-hidden rounded-[1px]" style={{ left: '3%', top: '4.8%', width: '94%', height: '77%' }}>
        {state === 'online' && (
          <div className="relative size-full bg-gradient-to-br from-[#97262c] via-[#7a1f24] to-[#c9924f]">
            <span className="absolute start-[8%] top-[18%] h-[14%] w-[45%] rounded-sm bg-white/80" />
            <span className="absolute start-[8%] top-[42%] h-[9%] w-[32%] rounded-sm bg-white/50" />
            <span className="absolute inset-x-0 bottom-0 h-[16%] bg-black/45" />
            <span className="absolute end-[8%] top-[16%] size-[34%] rounded-full bg-[#f8e6cc]/70" />
          </div>
        )}
        {state === 'logo' && (
          <div className="flex size-full items-center justify-center bg-black">
            <img src="/logo-baladna.png" alt="" className="h-[80%] drop-shadow-[0_0_4px_rgb(242_198_145_/_0.6)]" />
          </div>
        )}
        {state === 'sleeping' && (
          <div className="flex size-full items-center justify-center bg-[#0b0d1a]">
            <Moon className="size-4 text-indigo-300" />
          </div>
        )}
        {state === 'offline' && (
          <div className="flex size-full flex-col items-center justify-center bg-[#0a0a0a]">
            <WifiOff className="size-4 text-red-400" />
          </div>
        )}
        {/* Reflet sur la dalle */}
        <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.16)_0%,rgb(255_255_255/0.04)_35%,transparent_36%)]" />
      </div>
    </div>
  );
}

function ScreenCard({
  screen: s,
  place,
  uptime,
  since,
  now,
  dark,
  orgId,
  fmtDate,
}: {
  screen: ScreenDto;
  place: string;
  uptime: Uptime;
  since: (iso: string | null) => string;
  now: number;
  dark?: boolean;
  orgId: string;
  fmtDate: ReturnType<typeof useT>['fmtDate'];
}) {
  const { t } = useT();
  const state = stateOf(s);
  const S = STATE_STYLE[state];
  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl p-4 shadow-sm ring-1 transition hover:-translate-y-0.5 hover:shadow-lg',
        dark ? 'bg-slate-900 text-white ring-white/10' : 'bg-white ring-slate-200',
        state === 'offline' && (dark ? 'ring-red-500/60' : 'ring-red-300'),
      )}
    >
      {/* Lueur de l'état en haut de la carte */}
      <div aria-hidden className={cn('pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b to-transparent', S.glow)} />
      <div className={cn('absolute inset-x-0 top-0 h-1', S.bar)} />

      <div className="relative flex items-start gap-3">
        <SmartTv state={state} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-bold" title={s.name}>
            {s.name}
          </h3>
          <p className={cn('flex items-center gap-1 truncate text-xs', dark ? 'text-slate-400' : 'text-slate-500')} title={place}>
            <MapPin className="size-3 shrink-0" /> {place}
          </p>
        </div>
      </div>

      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2">
        <StatePill state={state} dark={dark} />
        <span className={cn('text-xs', state === 'offline' ? cn('font-semibold', dark ? 'text-red-300' : 'text-red-700') : dark ? 'text-slate-400' : 'text-slate-500')} title={s.lastSeenAt ? fmtDate(s.lastSeenAt) : undefined}>
          {state === 'offline' ? t('hors ligne depuis {when}', { when: since(s.lastSeenAt) }) : t('signal {when}', { when: since(s.lastSeenAt) })}
        </span>
      </div>

      <div className="relative mt-3">
        <UptimeStrip uptime={uptime} now={now} dark={dark} />
      </div>

      <dl className={cn('relative mt-3 grid grid-cols-3 gap-2 border-t pt-3 text-[11px]', dark ? 'border-white/10' : 'border-slate-100')}>
        {[
          { k: t('Adresse IP'), v: s.ipAddress },
          { k: t('Résolution'), v: s.resolution },
          { k: t('Version'), v: s.appVersion ? `v${s.appVersion}` : null },
        ].map((d) => (
          <div key={d.k} className="min-w-0">
            <dt className={dark ? 'text-slate-500' : 'text-slate-400'}>{d.k}</dt>
            <dd className="truncate font-mono font-medium" dir="ltr" title={d.v ?? undefined}>
              {d.v ?? '—'}
            </dd>
          </div>
        ))}
      </dl>

      {!dark && (
        <a
          href={previewUrl(orgId, `screen:${s.id}`)}
          target="_blank"
          rel="noreferrer"
          className="absolute end-3 top-3 rounded-lg bg-white/80 p-1.5 text-slate-500 opacity-0 shadow-sm ring-1 ring-slate-200 transition group-hover:opacity-100 hover:text-brand focus:opacity-100"
          title={t('Prévisualiser le contenu de cet écran')}
        >
          <Eye className="size-4" />
        </a>
      )}
    </article>
  );
}

function ScreenList({
  screens,
  placeOf,
  uptime,
  since,
  now,
}: {
  screens: ScreenDto[];
  placeOf: (s: ScreenDto) => string;
  uptime: Map<string, Uptime>;
  since: (iso: string | null) => string;
  now: number;
}) {
  const { t } = useT();
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <th className="px-3 py-2 text-start">{t('Écran')}</th>
            <th className="px-3 py-2 text-start">{t('État')}</th>
            <th className="px-3 py-2 text-start">{t('Lieu')}</th>
            <th className="px-3 py-2 text-start">{t('Dernier signal')}</th>
            <th className="w-56 px-3 py-2 text-start">{t('24 dernières heures')}</th>
            <th className="px-3 py-2 text-start">{t('Adresse IP')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {screens.map((s) => (
            <tr key={s.id} className={cn(stateOf(s) === 'offline' && 'bg-red-50/50')}>
              <td className="px-3 py-2.5 font-semibold text-slate-800">{s.name}</td>
              <td className="px-3 py-2.5">
                <StatePill state={stateOf(s)} />
              </td>
              <td className="px-3 py-2.5 text-slate-600">{placeOf(s)}</td>
              <td className="px-3 py-2.5 text-slate-600">{since(s.lastSeenAt)}</td>
              <td className="px-3 py-2.5">
                <UptimeStrip uptime={uptime.get(s.id)!} now={now} />
              </td>
              <td className="px-3 py-2.5 font-mono text-xs text-slate-500" dir="ltr">
                {s.ipAddress ?? '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Barre segmentée (fine) par état, avec 2 px d'espace entre les segments. */
function StackedBar({ counts, total, className }: { counts: Record<State, number>; total: number; className?: string }) {
  const { t } = useT();
  return (
    <div className={cn('flex w-full gap-0.5 overflow-hidden rounded-full bg-slate-100', className)} role="img" aria-label={STATES.map((st) => `${t(STATE_STYLE[st].label)} : ${counts[st]}`).join(', ')}>
      {STATES.filter((st) => counts[st] > 0).map((st) => (
        <div key={st} className={cn('h-full first:rounded-s-full last:rounded-e-full', STATE_STYLE[st].bar)} style={{ width: `${(counts[st] / total) * 100}%` }} title={`${t(STATE_STYLE[st].label)} : ${counts[st]} / ${total}`} />
      ))}
    </div>
  );
}

function BreakdownCard({ title, groups }: { title: string; groups: Group[] }) {
  const { t } = useT();
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <MapPin className="size-4" /> {title}
        </span>
      }
    >
      <ul className="space-y-3">
        {groups.map((g) => (
          <li key={g.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold text-slate-800">{g.name}</span>
              <span className="text-slate-500 tabular-nums">
                {t('{on} / {total} en ligne', { on: g.total - g.counts.offline, total: g.total })}
                {g.counts.offline > 0 && <span className="ms-2 font-semibold text-red-700">{t('{n} hors ligne', { n: g.counts.offline })}</span>}
              </span>
            </div>
            <StackedBar counts={g.counts} total={g.total} className="mt-1.5 h-2" />
          </li>
        ))}
      </ul>
    </Card>
  );
}
