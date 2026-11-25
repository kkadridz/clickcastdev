/**
 * Supervision des écrans : statistiques en ligne / hors ligne / en veille,
 * répartition par area, par zone et par emplacement exact, et détail de chaque écran
 * (où il se trouve, depuis quand il est hors ligne, adresse IP…).
 * Mise à jour en direct (connexion, déconnexion, mise en veille d'un écran).
 * En bas : historique des déconnexions / reconnexions des 30 derniers jours.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Activity, MapPin, MonitorSmartphone, Moon, Wifi, WifiOff } from 'lucide-react';
import { ADMIN_EVENTS, type ScreenDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { useAdminEvent } from '../realtime';
import { Alert, Card, Spinner } from '../ui';
import { OutageHistoryCard } from './OutageHistory';

const REFRESH_MS = 20_000;

type State = 'online' | 'sleeping' | 'offline';
const stateOf = (s: ScreenDto): State => (!s.online ? 'offline' : s.sleeping ? 'sleeping' : 'online');

// Couleurs d'état (les mêmes que la page Écrans et zones), toujours accompagnées d'une icône et d'un libellé.
const STATE_STYLE: Record<State, { bar: string; text: string; soft: string; icon: typeof Wifi; label: string }> = {
  online: { bar: 'bg-emerald-500', text: 'text-emerald-700', soft: 'bg-emerald-50', icon: Wifi, label: 'En ligne' },
  sleeping: { bar: 'bg-indigo-500', text: 'text-indigo-700', soft: 'bg-indigo-50', icon: Moon, label: 'En veille' },
  offline: { bar: 'bg-red-500', text: 'text-red-700', soft: 'bg-red-50', icon: WifiOff, label: 'Hors ligne' },
};
const STATES: State[] = ['online', 'sleeping', 'offline'];

interface Group {
  key: string;
  name: string;
  counts: Record<State, number>;
  total: number;
}

function groupBy(screens: ScreenDto[], keyOf: (s: ScreenDto) => string | null, fallback: string): Group[] {
  const map = new Map<string, Group>();
  for (const s of screens) {
    const name = keyOf(s) ?? fallback;
    const g = map.get(name) ?? { key: name, name, counts: { online: 0, sleeping: 0, offline: 0 }, total: 0 };
    g.counts[stateOf(s)]++;
    g.total++;
    map.set(name, g);
  }
  // Les groupes avec des écrans hors ligne d'abord, puis par nom.
  return [...map.values()].sort((a, b) => b.counts.offline - a.counts.offline || a.name.localeCompare(b.name));
}

export function SupervisionPage() {
  const { t, locale, fmtDate } = useT();
  const { org } = useOrg();
  const [screens, setScreens] = useState<ScreenDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      setScreens(await api<ScreenDto[]>('/screens'));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('Chargement impossible'));
    }
  }, [t]);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      void load();
      setTick((n) => n + 1); // « hors ligne depuis… » se met à jour
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load, org.id]);
  useAdminEvent(ADMIN_EVENTS.screensChanged, load);

  /** Durée écoulée lisible : « 3 min », « 2 h », « 4 j ». */
  const since = (iso: string | null) => {
    if (!iso) return t('jamais vu');
    const sec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (sec < 60) return t('à l’instant');
    if (sec < 3600) return rtf.format(-Math.round(sec / 60), 'minute');
    if (sec < 86400) return rtf.format(-Math.round(sec / 3600), 'hour');
    return rtf.format(-Math.round(sec / 86400), 'day');
  };

  const stats = useMemo(() => {
    const list = screens ?? [];
    const counts: Record<State, number> = { online: 0, sleeping: 0, offline: 0 };
    for (const s of list) counts[stateOf(s)]++;
    return {
      total: list.length,
      counts,
      // Disponibilité : écrans qui répondent (en ligne ou en veille planifiée).
      availability: list.length ? Math.round(((counts.online + counts.sleeping) / list.length) * 100) : null,
      byArea: groupBy(list, (s) => s.area?.name ?? null, t('Sans area')),
      byZone: groupBy(list, (s) => (s.zone ? [s.area?.name, s.zone.name].filter(Boolean).join(' › ') : null), t('Sans zone')),
      byLocation: groupBy(list, (s) => (s.location ? `${s.zone?.name ?? ''} › ${s.location.name}` : null), t('Emplacement non précisé')),
      offline: list.filter((s) => !s.online).sort((a, b) => (a.lastSeenAt ?? '').localeCompare(b.lastSeenAt ?? '')),
      online: list.filter((s) => s.online).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }, [screens, t]);

  if (error && !screens) return <Alert kind="error">{error}</Alert>;
  if (!screens) return <Spinner />;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-bold">
            <Activity className="size-7 text-brand" /> {t('Supervision des écrans')}
          </h1>
          <p className="text-sm text-slate-500">{t('État des écrans de l’entité, mis à jour en direct.')}</p>
        </div>
        <Link to="/ecrans" className="text-sm font-semibold text-brand hover:underline">
          {t('Gérer les écrans et zones')}
        </Link>
      </div>

      {stats.total === 0 ? (
        <Card>
          <div className="py-10 text-center text-sm text-slate-500">
            <MonitorSmartphone className="mx-auto size-10 text-slate-300" />
            <p className="mt-2">{t('Aucun écran associé pour le moment.')}</p>
          </div>
        </Card>
      ) : (
        <>
          {/* Chiffres clés */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label={t('Écrans associés')} value={stats.total} icon={MonitorSmartphone} />
            {STATES.map((st) => (
              <StatTile
                key={st}
                label={t(STATE_STYLE[st].label)}
                value={stats.counts[st]}
                icon={STATE_STYLE[st].icon}
                tone={st}
                hint={t('{p} % des écrans', { p: Math.round((stats.counts[st] / stats.total) * 100) })}
              />
            ))}
          </div>

          {/* Répartition globale */}
          <Card>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold text-slate-800">{t('Disponibilité')}</h2>
              <p className="text-sm text-slate-500">
                {t('{p} % des écrans répondent (en ligne ou en veille planifiée).', { p: stats.availability ?? 0 })}
              </p>
            </div>
            <StackedBar counts={stats.counts} total={stats.total} className="mt-3 h-4" />
            <Legend />
          </Card>

          <div className="grid gap-6 lg:grid-cols-3">
            <BreakdownCard title={t('Par area')} groups={stats.byArea} />
            <BreakdownCard title={t('Par zone')} groups={stats.byZone} />
            <BreakdownCard title={t('Par emplacement exact')} groups={stats.byLocation} />
          </div>

          {/* Détail : hors ligne d'abord */}
          <Card
            title={
              <span className="flex items-center gap-2 text-red-700">
                <WifiOff className="size-4" /> {t('Écrans hors ligne ({n})', { n: stats.offline.length })}
              </span>
            }
          >
            {stats.offline.length === 0 ? (
              <p className="py-4 text-center text-sm text-emerald-700">{t('Tous les écrans sont en ligne.')}</p>
            ) : (
              <ScreenTable
                screens={stats.offline}
                columns={[
                  {
                    head: t('Hors ligne depuis'),
                    cell: (s) => (
                      <span className="font-semibold text-red-700" title={s.lastSeenAt ? fmtDate(s.lastSeenAt) : undefined}>
                        {since(s.lastSeenAt)}
                      </span>
                    ),
                  },
                  { head: t('Dernier signal'), cell: (s) => (s.lastSeenAt ? fmtDate(s.lastSeenAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—') },
                ]}
              />
            )}
          </Card>

          <Card
            title={
              <span className="flex items-center gap-2 text-emerald-700">
                <Wifi className="size-4" /> {t('Écrans en ligne ({n})', { n: stats.online.length })}
              </span>
            }
          >
            {stats.online.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">{t('Aucun écran en ligne.')}</p>
            ) : (
              <ScreenTable
                screens={stats.online}
                columns={[
                  {
                    head: t('État'),
                    cell: (s) => {
                      const st = STATE_STYLE[stateOf(s)];
                      const Icon = st.icon;
                      return (
                        <span className={cn('inline-flex items-center gap-1.5 font-semibold', st.text)}>
                          <Icon className="size-4" /> {t(st.label)}
                        </span>
                      );
                    },
                  },
                  { head: t('Dernier signal'), cell: (s) => since(s.lastSeenAt) },
                  { head: t('Résolution'), cell: (s) => <span dir="ltr">{s.resolution ?? '—'}</span> },
                ]}
              />
            )}
          </Card>

          <OutageHistoryCard screens={screens} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Éléments
// ---------------------------------------------------------------------
function StatTile({ label, value, icon: Icon, tone, hint }: { label: string; value: number; icon: typeof Wifi; tone?: State; hint?: string }) {
  const style = tone ? STATE_STYLE[tone] : null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className={cn('flex items-center gap-2 text-sm font-semibold', style ? style.text : 'text-slate-600')}>
        <Icon className="size-4" /> {label}
      </div>
      <div className="mt-2 text-4xl font-extrabold text-slate-900 tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

/** Barre empilée en ligne / en veille / hors ligne (espaces de 2 px entre les segments). */
function StackedBar({ counts, total, className }: { counts: Record<State, number>; total: number; className?: string }) {
  const { t } = useT();
  return (
    <div className={cn('flex w-full gap-0.5 overflow-hidden rounded-full bg-slate-100', className)} role="img" aria-label={STATES.map((st) => `${t(STATE_STYLE[st].label)} : ${counts[st]}`).join(', ')}>
      {STATES.filter((st) => counts[st] > 0).map((st) => (
        <div
          key={st}
          className={cn('h-full first:rounded-s-full last:rounded-e-full', STATE_STYLE[st].bar)}
          style={{ width: `${(counts[st] / total) * 100}%` }}
          title={`${t(STATE_STYLE[st].label)} : ${counts[st]} / ${total}`}
        />
      ))}
    </div>
  );
}

function Legend() {
  const { t } = useT();
  return (
    <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
      {STATES.map((st) => {
        const Icon = STATE_STYLE[st].icon;
        return (
          <span key={st} className="inline-flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-full', STATE_STYLE[st].bar)} />
            <Icon className="size-3.5 text-slate-500" /> {t(STATE_STYLE[st].label)}
          </span>
        );
      })}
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
                {t('{on} / {total} en ligne', { on: g.counts.online + g.counts.sleeping, total: g.total })}
                {g.counts.offline > 0 && <span className="ms-2 font-semibold text-red-700">{t('{n} hors ligne', { n: g.counts.offline })}</span>}
              </span>
            </div>
            <StackedBar counts={g.counts} total={g.total} className="mt-1.5 h-2.5" />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ScreenTable({ screens, columns }: { screens: ScreenDto[]; columns: Array<{ head: string; cell: (s: ScreenDto) => React.ReactNode }> }) {
  const { t } = useT();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-start text-xs font-semibold tracking-wide text-slate-500 uppercase">
            <th className="py-2 pe-4 text-start">{t('Écran')}</th>
            <th className="py-2 pe-4 text-start">{t('Area')}</th>
            <th className="py-2 pe-4 text-start">{t('Zone')}</th>
            <th className="py-2 pe-4 text-start">{t('Emplacement exact')}</th>
            {columns.map((c) => (
              <th key={c.head} className="py-2 pe-4 text-start">
                {c.head}
              </th>
            ))}
            <th className="py-2 text-start">{t('Adresse IP')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {screens.map((s) => (
            <tr key={s.id}>
              <td className="py-2.5 pe-4 font-semibold text-slate-800">{s.name}</td>
              <td className="py-2.5 pe-4 text-slate-600">{s.area?.name ?? <span className="text-slate-400">—</span>}</td>
              <td className="py-2.5 pe-4 text-slate-600">{s.zone?.name ?? <span className="text-slate-400">{t('Sans zone')}</span>}</td>
              <td className="py-2.5 pe-4 text-slate-600">{s.location?.name ?? <span className="text-slate-400">—</span>}</td>
              {columns.map((c) => (
                <td key={c.head} className="py-2.5 pe-4 text-slate-600">
                  {c.cell(s)}
                </td>
              ))}
              <td className="py-2.5 font-mono text-xs text-slate-500" dir="ltr">
                {s.ipAddress ?? '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
