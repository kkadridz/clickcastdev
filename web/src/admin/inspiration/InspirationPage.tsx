/**
 * Proverbes et idée du jour (par entité), en trois onglets :
 *  - Enchaînement : N proverbes puis M idées, une diapositive toutes les N annonces,
 *    ou proverbes seuls / idées seules / désactivé ;
 *  - Proverbes : saisie, import Excel (canevas), bibliothèque intégrée, citations en ligne ;
 *  - Idées du jour : QR code vers l'adresse des idées (généré ou personnalisé) et idées retenues.
 */
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Lightbulb, ListOrdered, Quote } from 'lucide-react';
import { type InspirationSettingsDto, type InspirationSettingsInput } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Spinner } from '../ui';
import { IdeasTab } from './IdeasTab';
import { ProverbsTab } from './ProverbsTab';
import { SequenceTab } from './SequenceTab';

const TABS = [
  { key: 'enchainement', label: 'Enchaînement', icon: ListOrdered },
  { key: 'proverbes', label: 'Proverbes', icon: Quote },
  { key: 'idees', label: 'Idées du jour', icon: Lightbulb },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/** Réglages de l'entité : lecture et enregistrement partiel (les autres valeurs sont conservées). */
export function useInspirationSettings() {
  const { org } = useOrg();
  const [settings, setSettings] = useState<InspirationSettingsDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setSettings(null);
    api<InspirationSettingsDto>('/inspiration/settings')
      .then(setSettings)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Chargement impossible'));
  }, [org.id]);
  const save = useCallback(
    async (patch: Partial<InspirationSettingsInput>) => {
      if (!settings) return;
      const { qrImageUrl: _url, lastOnlineSyncAt: _last, canManageAll: _all, ...current } = settings;
      const next = await api<InspirationSettingsDto>('/inspiration/settings', { method: 'PUT', body: { ...current, ...patch } });
      setSettings(next);
      return next;
    },
    [settings],
  );
  return { settings, setSettings, save, error };
}

export function InspirationPage() {
  const { t } = useT();
  const [params, setParams] = useSearchParams();
  const inspiration = useInspirationSettings();
  // Limité à certains lieux : seulement les idées du jour de ses lieux.
  const all = inspiration.settings?.canManageAll ?? true;
  const tabs = all ? TABS : TABS.filter((x) => x.key === 'idees');
  const tab: TabKey = (tabs.find((x) => x.key === params.get('onglet'))?.key ?? tabs[0]!.key) as TabKey;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <Quote className="size-7 text-brand" /> {t('Proverbes et idée du jour')}
        </h1>
        <p className="mt-1 text-slate-500">
          {t('Des diapositives « proverbe » et « idée du jour » s’intercalent entre les annonces sur les écrans de l’entité.')}
        </p>
      </div>

      <div className="flex gap-1 border-b border-slate-200" role="tablist">
        {tabs.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setParams({ onglet: key }, { replace: true })}
            className={cn(
              '-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors',
              tab === key ? 'border-brand text-brand' : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <Icon className="size-4" /> {t(label)}
          </button>
        ))}
      </div>

      {inspiration.error ? (
        <Alert kind="error">{inspiration.error}</Alert>
      ) : !inspiration.settings ? (
        <Spinner />
      ) : tab === 'enchainement' ? (
        <SequenceTab settings={inspiration.settings} save={inspiration.save} />
      ) : tab === 'proverbes' ? (
        <ProverbsTab settings={inspiration.settings} save={inspiration.save} />
      ) : (
        <IdeasTab settings={inspiration.settings} save={inspiration.save} />
      )}
    </div>
  );
}

export type SaveSettings = (patch: Partial<InspirationSettingsInput>) => Promise<InspirationSettingsDto | undefined>;
