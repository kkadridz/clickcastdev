/**
 * Historique des actions : qui a fait quoi, et quand (Administrateur, Validateur).
 */
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import type { AuditPageDto } from '@baladna/shared';
import { api } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { Button, Card, Field, Spinner, inputClass } from '../ui';

const ACTION_LABELS: Record<string, string> = {
  CREATE: 'Création',
  UPDATE: 'Modification',
  DELETE: 'Suppression',
  SUBMIT: 'Soumission à validation',
  APPROVE: 'Validation',
  REJECT: 'Refus',
  PUBLISH: 'Publication',
  LOGIN: 'Connexion',
  LOGIN_FAILED: 'Échec de connexion',
  LOGIN_LOCKED: 'Compte bloqué',
  PASSWORD_CHANGE: 'Changement de mot de passe',
  UPLOAD: 'Envoi de fichier',
  PAIR: 'Association d’écran',
  REORDER: 'Nouvel ordre',
  ACTIVATE: 'Activation',
  DEACTIVATE: 'Désactivation',
  ALERT_REQUEST: 'Alerte demandée (à valider)',
  ALERT_ON: 'Alerte déclenchée',
  ALERT_REJECT: 'Alerte refusée',
  ALERT_CANCEL: 'Demande d’alerte annulée',
  ALERT_OFF: 'Alerte retirée',
  ACCIDENT: 'Accident déclaré',
  IMPORT: 'Import',
  NOMINATION_SELECT: 'Employé du mois désigné',
  NOMINATION_REJECT: 'Proposition non retenue',
  NOMINATION_RESET: 'Proposition remise en attente',
};

const ENTITY_LABELS: Record<string, string> = {
  Content: 'Contenu',
  TickerMessage: 'Bandeau',
  MediaFile: 'Fichier',
  Screen: 'Écran',
  Zone: 'Zone',
  Area: 'Area',
  ExactLocation: 'Emplacement exact',
  User: 'Utilisateur',
  EmergencyAlert: 'Alerte urgente',
  SafetyCounter: 'Jours sans accident',
  SleepSchedule: 'Planning de veille',
  CustomOccasion: 'Date importante',
  AllowedScreenNetwork: 'Adresse IP autorisée',
  Proverb: 'Proverbe',
  DailyIdea: 'Idée du jour',
  InspirationSettings: 'Proverbes et idées (réglages)',
  EmployeeNomination: 'Employé du mois',
  TickerSettings: 'Bandeau défilant (complet)',
  ScreenContent: 'Contenu sur un écran précis',
};

const ACTION_COLORS: Record<string, string> = {
  DELETE: 'text-red-700',
  REJECT: 'text-red-700',
  LOGIN_FAILED: 'text-red-700',
  LOGIN_LOCKED: 'text-red-700',
  ALERT_ON: 'text-red-700 font-bold',
  ACCIDENT: 'text-red-700',
  APPROVE: 'text-emerald-700',
  PUBLISH: 'text-emerald-700',
};

interface Filters {
  actions: string[];
  entityTypes: string[];
  users: Array<{ id: string; name: string }>;
}

/** Résumé lisible des détails (titre, nom ou texte en premier). */
function summary(details: Record<string, unknown> | null): string {
  if (!details) return '';
  const main = details.title ?? details.name ?? details.text;
  const rest = Object.entries(details)
    .filter(([k]) => !['title', 'name', 'text'].includes(k))
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
  return [main ? `« ${String(main)} »` : '', rest].filter(Boolean).join(' — ');
}

export function AuditPage() {
  const { t, fmtDate } = useT();
  const [filters, setFilters] = useState<Filters | null>(null);
  const [query, setQuery] = useState({ userId: '', action: '', entityType: '', from: '', to: '', page: 1 });
  const [data, setData] = useState<AuditPageDto | null>(null);

  useEffect(() => {
    api<Filters>('/audit/filters').then(setFilters).catch(() => undefined);
  }, []);

  useEffect(() => {
    setData(null);
    const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '').map(([k, v]) => [k, String(v)]));
    api<AuditPageDto>(`/audit?${params}`).then(setData).catch(() => setData({ items: [], total: 0, page: 1, pageSize: 50 }));
  }, [query]);

  const set = (p: Partial<typeof query>) => setQuery((q) => ({ ...q, ...p, page: p.page ?? 1 }));
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <History className="size-6" /> {t('Historique des actions')}
        </h1>
        <p className="text-sm text-slate-500">{t('Qui a publié, validé, modifié ou supprimé quoi, et quand.')}</p>
      </div>

      <Card>
        <div className="grid gap-4 md:grid-cols-5">
          <Field label={t('Utilisateur')}>
            <select value={query.userId} onChange={(e) => set({ userId: e.target.value })} className={inputClass()}>
              <option value="">{t('Tous')}</option>
              {filters?.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Action')}>
            <select value={query.action} onChange={(e) => set({ action: e.target.value })} className={inputClass()}>
              <option value="">{t('Toutes')}</option>
              {filters?.actions.map((a) => (
                <option key={a} value={a}>
                  {t(ACTION_LABELS[a] ?? a)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Élément')}>
            <select value={query.entityType} onChange={(e) => set({ entityType: e.target.value })} className={inputClass()}>
              <option value="">{t('Tous')}</option>
              {filters?.entityTypes.map((e) => (
                <option key={e} value={e}>
                  {t(ENTITY_LABELS[e] ?? e)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Du')}>
            <input type="date" value={query.from} onChange={(e) => set({ from: e.target.value })} className={inputClass()} />
          </Field>
          <Field label={t('Au')}>
            <input type="date" value={query.to} onChange={(e) => set({ to: e.target.value })} className={inputClass()} />
          </Field>
        </div>
      </Card>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        {data === null ? (
          <Spinner />
        ) : data.items.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">{t('Aucune action pour ces critères.')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3 text-start">{t('Date')}</th>
                <th className="px-4 py-3 text-start">{t('Utilisateur')}</th>
                <th className="px-4 py-3 text-start">{t('Action')}</th>
                <th className="px-4 py-3 text-start">{t('Élément')}</th>
                <th className="px-4 py-3 text-start">{t('Détails')}</th>
                <th className="px-4 py-3 text-start">{t('Adresse IP')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-2 whitespace-nowrap text-slate-600">{fmtDate(r.createdAt, { dateStyle: 'short', timeStyle: 'medium' })}</td>
                  <td className="px-4 py-2 font-medium">{r.user?.name ?? '—'}</td>
                  <td className={cn('px-4 py-2 whitespace-nowrap', ACTION_COLORS[r.action] ?? 'text-slate-700')}>{t(ACTION_LABELS[r.action] ?? r.action)}</td>
                  <td className="px-4 py-2 whitespace-nowrap text-slate-600">{t(ENTITY_LABELS[r.entityType] ?? r.entityType)}</td>
                  <td className="max-w-md px-4 py-2 text-slate-600" dir="auto">
                    <span className="line-clamp-2 break-words">{summary(r.details)}</span>
                  </td>
                  <td className="px-4 py-2 whitespace-nowrap text-xs text-slate-400" dir="ltr">
                    {r.ipAddress?.replace(/^::ffff:/, '') ?? ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <Button variant="secondary" disabled={query.page <= 1} onClick={() => set({ page: query.page - 1 })} aria-label={t('Page précédente')}>
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </Button>
          <span>{t('Page {page} sur {pages} · {total} actions', { page: query.page, pages, total: data.total })}</span>
          <Button variant="secondary" disabled={query.page >= pages} onClick={() => set({ page: query.page + 1 })} aria-label={t('Page suivante')}>
            <ChevronRight className="size-4 rtl:rotate-180" />
          </Button>
        </div>
      )}
    </div>
  );
}
