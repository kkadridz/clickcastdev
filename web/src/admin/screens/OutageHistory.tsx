/**
 * Supervision · Historique des déconnexions des écrans (30 derniers jours).
 * Pour chaque coupure : écran, lieu, date et heure de déconnexion, date et heure de reconnexion
 * (ou « toujours hors ligne ») et durée. Filtre par période et par écran, export CSV.
 * Au-delà de 30 jours, le serveur supprime automatiquement l'historique.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, History, WifiOff } from 'lucide-react';
import { ADMIN_EVENTS, OUTAGE_HISTORY_DAYS, type ScreenDto, type ScreenOutageDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { useAdminEvent } from '../realtime';
import { Alert, Badge, Button, Card, inputClass, Spinner } from '../ui';

const PERIODS = [
  { days: 1, label: '24 dernières heures' },
  { days: 7, label: '7 derniers jours' },
  { days: 30, label: '30 derniers jours' },
];

export function OutageHistoryCard({ screens }: { screens: ScreenDto[] }) {
  const { t, fmtDate } = useT();
  const { org } = useOrg();
  const [days, setDays] = useState<number>(7);
  const [screenId, setScreenId] = useState('');
  const [rows, setRows] = useState<ScreenOutageDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ days: String(days), ...(screenId && { screenId }) });
      setRows(await api<ScreenOutageDto[]>(`/screens/outages?${q}`));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('Chargement impossible'));
    }
  }, [days, screenId, t]);
  useEffect(() => {
    void load();
  }, [load, org.id]);
  useAdminEvent(ADMIN_EVENTS.screensChanged, load);

  /** Durée lisible : « 45 s », « 12 min », « 2 h 05 min », « 3 j 4 h ». */
  const duration = (sec: number) => {
    if (sec < 60) return t('{s} s', { s: sec });
    const min = Math.floor(sec / 60);
    if (min < 60) return t('{m} min', { m: min });
    const h = Math.floor(min / 60);
    if (h < 24) return t('{h} h {m} min', { h, m: String(min % 60).padStart(2, '0') });
    return t('{d} j {h} h', { d: Math.floor(h / 24), h: h % 24 });
  };
  const when = (iso: string) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const placeOf = (o: ScreenOutageDto) => [o.area?.name, o.zone?.name, o.location?.name].filter(Boolean).join(' › ') || t('Sans zone');

  const summary = useMemo(() => {
    const list = rows ?? [];
    return {
      count: list.length,
      totalSec: list.reduce((sum, o) => sum + o.durationSec, 0),
      screens: new Set(list.map((o) => o.screen.id)).size,
      ongoing: list.filter((o) => !o.endedAt).length,
    };
  }, [rows]);

  function exportCsv() {
    const cell = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const head = [t('Écran'), t('Area'), t('Zone'), t('Emplacement exact'), t('Déconnecté le'), t('Reconnecté le'), t('Durée (minutes)')];
    const lines = (rows ?? []).map((o) =>
      [
        o.screen.name,
        o.area?.name ?? '',
        o.zone?.name ?? '',
        o.location?.name ?? '',
        new Date(o.startedAt).toLocaleString(),
        o.endedAt ? new Date(o.endedAt).toLocaleString() : t('Toujours hors ligne'),
        String(Math.round(o.durationSec / 60)),
      ]
        .map(cell)
        .join(';'),
    );
    // BOM pour qu'Excel lise correctement les accents.
    const blob = new Blob(['﻿' + [head.map(cell).join(';'), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `deconnexions-ecrans-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <History className="size-4 text-brand" /> {t('Historique des déconnexions')}
        </span>
      }
      actions={
        <Button variant="secondary" disabled={!rows?.length} onClick={exportCsv}>
          <Download className="size-4" /> {t('Exporter (Excel / CSV)')}
        </Button>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          {t('Chaque coupure d’un écran est enregistrée : heure de déconnexion (dernier signal reçu) et heure de reconnexion. L’historique est conservé {n} jours, puis supprimé automatiquement.', { n: OUTAGE_HISTORY_DAYS })}
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg bg-slate-200/60 p-1" role="group" aria-label={t('Période')}>
            {PERIODS.map((p) => (
              <button
                key={p.days}
                type="button"
                aria-pressed={days === p.days}
                onClick={() => setDays(p.days)}
                className={cn('rounded-md px-3 py-1.5 text-sm font-medium', days === p.days ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}
              >
                {t(p.label)}
              </button>
            ))}
          </div>
          <select value={screenId} onChange={(e) => setScreenId(e.target.value)} className={cn(inputClass(), 'w-auto min-w-56')} aria-label={t('Écran')}>
            <option value="">{t('Tous les écrans')}</option>
            {screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {error && <Alert kind="error">{error}</Alert>}

        {rows === null ? (
          <Spinner />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-4">
              <Figure label={t('Déconnexions')} value={String(summary.count)} />
              <Figure label={t('Écrans concernés')} value={String(summary.screens)} />
              <Figure label={t('Temps total hors ligne')} value={summary.count ? duration(summary.totalSec) : '—'} />
              <Figure label={t('Toujours hors ligne')} value={String(summary.ongoing)} alert={summary.ongoing > 0} />
            </div>

            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-emerald-700">{t('Aucune déconnexion sur cette période.')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      <th className="py-2 pe-4 text-start">{t('Écran')}</th>
                      <th className="py-2 pe-4 text-start">{t('Lieu')}</th>
                      <th className="py-2 pe-4 text-start">{t('Déconnecté le')}</th>
                      <th className="py-2 pe-4 text-start">{t('Reconnecté le')}</th>
                      <th className="py-2 text-end">{t('Durée')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((o) => (
                      <tr key={o.id} className={cn(!o.endedAt && 'bg-red-50/60')}>
                        <td className="py-2.5 pe-4 font-semibold text-slate-800">{o.screen.name}</td>
                        <td className="py-2.5 pe-4 text-slate-600">{placeOf(o)}</td>
                        <td className="py-2.5 pe-4 whitespace-nowrap text-slate-700">
                          <span className="inline-flex items-center gap-1.5">
                            <WifiOff className="size-3.5 text-red-600" /> {when(o.startedAt)}
                          </span>
                        </td>
                        <td className="py-2.5 pe-4 whitespace-nowrap text-slate-700">
                          {o.endedAt ? when(o.endedAt) : <Badge className="bg-red-600 text-white">{t('Toujours hors ligne')}</Badge>}
                        </td>
                        <td className={cn('py-2.5 text-end font-semibold whitespace-nowrap tabular-nums', o.endedAt ? 'text-slate-700' : 'text-red-700')}>
                          {duration(o.durationSec)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}

function Figure({ label, value, alert = false }: { label: string; value: string; alert?: boolean }) {
  return (
    <div className={cn('rounded-xl border px-4 py-3', alert ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-slate-50')}>
      <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</div>
      <div className={cn('mt-1 text-2xl font-bold tabular-nums', alert ? 'text-red-700' : 'text-slate-800')}>{value}</div>
    </div>
  );
}
