/**
 * Onglet « Enchaînement » : combien de proverbes puis combien d'idées, et à quelle
 * fréquence ces diapositives s'intercalent entre les annonces.
 */
import { useEffect, useState } from 'react';
import { Lightbulb, Quote, Save } from 'lucide-react';
import type { InspirationSettingsDto } from '@baladna/shared';
import { ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { Alert, Button, Card, Field, inputClass } from '../ui';
import type { SaveSettings } from './InspirationPage';
import { placesToTarget, TargetField, targetToPlaces, type TargetValue } from '../ZoneTargetField';

interface Draft {
  /** Lieux d'affichage des proverbes (toute l'entité par défaut) */
  proverbTarget: TargetValue;
  proverbsEnabled: boolean;
  ideasEnabled: boolean;
  proverbsInRow: number;
  ideasInRow: number;
  everyNContents: number;
  durationSec: number;
}

const PRESETS: Array<{ label: string; draft: Pick<Draft, 'proverbsEnabled' | 'ideasEnabled' | 'proverbsInRow' | 'ideasInRow'> }> = [
  { label: '3 proverbes puis 1 idée', draft: { proverbsEnabled: true, ideasEnabled: true, proverbsInRow: 3, ideasInRow: 1 } },
  { label: '2 proverbes puis 1 idée', draft: { proverbsEnabled: true, ideasEnabled: true, proverbsInRow: 2, ideasInRow: 1 } },
  { label: '1 proverbe puis 1 idée', draft: { proverbsEnabled: true, ideasEnabled: true, proverbsInRow: 1, ideasInRow: 1 } },
  { label: '1 proverbe puis 2 idées', draft: { proverbsEnabled: true, ideasEnabled: true, proverbsInRow: 1, ideasInRow: 2 } },
  { label: 'Proverbes seulement', draft: { proverbsEnabled: true, ideasEnabled: false, proverbsInRow: 1, ideasInRow: 1 } },
  { label: 'Idées seulement', draft: { proverbsEnabled: false, ideasEnabled: true, proverbsInRow: 1, ideasInRow: 1 } },
  { label: 'Désactivé', draft: { proverbsEnabled: false, ideasEnabled: false, proverbsInRow: 1, ideasInRow: 1 } },
];

const toDraft = (s: InspirationSettingsDto): Draft => ({
  proverbTarget: placesToTarget(s.proverbPlaces),
  proverbsEnabled: s.proverbsEnabled,
  ideasEnabled: s.ideasEnabled,
  proverbsInRow: s.proverbsInRow,
  ideasInRow: s.ideasInRow,
  everyNContents: s.everyNContents,
  durationSec: s.durationSec,
});

export function SequenceTab({ settings, save }: { settings: InspirationSettingsDto; save: SaveSettings }) {
  const { t } = useT();
  const [d, setD] = useState<Draft>(() => toDraft(settings));
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => setD(toDraft(settings)), [settings]);
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));

  // Enchaînement visible : P P P I → P P P I…
  const pattern = [...Array<'P'>(d.proverbsEnabled ? d.proverbsInRow : 0).fill('P'), ...Array<'I'>(d.ideasEnabled ? d.ideasInRow : 0).fill('I')];
  const activePreset = PRESETS.find(
    (p) =>
      p.draft.proverbsEnabled === d.proverbsEnabled &&
      p.draft.ideasEnabled === d.ideasEnabled &&
      (!d.proverbsEnabled || !d.ideasEnabled || (p.draft.proverbsInRow === d.proverbsInRow && p.draft.ideasInRow === d.ideasInRow)),
  );

  async function submit() {
    setSaving(true);
    setMessage(null);
    try {
      const { proverbTarget, ...rest } = d;
      await save({ ...rest, proverbPlaces: targetToPlaces(proverbTarget) });
      setMessage({ kind: 'success', text: t('Enchaînement enregistré : les écrans se mettent à jour.') });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Enregistrement impossible') });
    } finally {
      setSaving(false);
    }
  }

  const numberSelect = (value: number, onChange: (n: number) => void, max: number, label: (n: number) => string, disabled = false) => (
    <select value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className={inputClass()}>
      {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
        <option key={n} value={n}>
          {label(n)}
        </option>
      ))}
    </select>
  );

  return (
    <div className="space-y-6">
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <Card title={t('Choix rapide')}>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => set(p.draft)}
              aria-pressed={activePreset === p}
              className={cn(
                'rounded-full border px-4 py-2 text-sm font-semibold transition-colors',
                activePreset === p ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand',
              )}
            >
              {t(p.label)}
            </button>
          ))}
        </div>
      </Card>

      <Card title={t('Réglage détaillé')}>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <label className="flex items-center gap-2 font-semibold text-slate-800">
              <input type="checkbox" checked={d.proverbsEnabled} onChange={(e) => set({ proverbsEnabled: e.target.checked })} className="size-4 accent-brand" />
              <Quote className="size-4 text-brand" /> {t('Afficher les proverbes')}
            </label>
            <Field label={t('Proverbes à la suite')}>
              {numberSelect(d.proverbsInRow, (n) => set({ proverbsInRow: n }), 5, (n) => t('{n} proverbe(s)', { n }), !d.proverbsEnabled)}
            </Field>
          </div>
          <div className="space-y-3 rounded-xl border border-slate-200 p-4">
            <label className="flex items-center gap-2 font-semibold text-slate-800">
              <input type="checkbox" checked={d.ideasEnabled} onChange={(e) => set({ ideasEnabled: e.target.checked })} className="size-4 accent-brand" />
              <Lightbulb className="size-4 text-gold-dark" /> {t('Afficher les idées du jour')}
            </label>
            <Field label={t('Idées à la suite')}>
              {numberSelect(d.ideasInRow, (n) => set({ ideasInRow: n }), 5, (n) => t('{n} idée(s)', { n }), !d.ideasEnabled)}
            </Field>
          </div>
          <div className="md:col-span-2">
            <TargetField
              value={d.proverbTarget}
              onChange={(proverbTarget) => set({ proverbTarget })}
              perms={['inspiration.manage']}
              allowGroup={false}
              legend={t('Écrans qui affichent les proverbes')}
              disabled={!d.proverbsEnabled}
            />
            <p className="mt-1 text-xs text-slate-500">{t('Les idées du jour ont chacune leurs propres lieux (onglet « Idées du jour »).')}</p>
          </div>
          <Field label={t('Fréquence')} hint={t('Nombre d’annonces ou de vidéos entre deux diapositives « proverbe / idée »')}>
            {numberSelect(d.everyNContents, (n) => set({ everyNContents: n }), 10, (n) => (n === 1 ? t('Après chaque annonce') : t('Toutes les {n} annonces', { n })))}
          </Field>
          <Field label={t('Durée à l’écran (secondes)')}>
            <input type="number" min={5} max={60} value={d.durationSec} onChange={(e) => set({ durationSec: Number(e.target.value) })} className={inputClass()} />
          </Field>
        </div>

        <div className="mt-6 rounded-xl bg-slate-50 p-4">
          <p className="text-sm font-semibold text-slate-700">{t('Ce que verront les écrans')}</p>
          {pattern.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">{t('Aucun proverbe ni idée : seules les annonces et vidéos tournent.')}</p>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={t('Enchaînement')}>
              {[...pattern, ...pattern].map((k, i) => (
                <span
                  key={i}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold',
                    k === 'P' ? 'bg-brand/10 text-brand' : 'bg-gold-light text-brand-darker',
                    i >= pattern.length && 'opacity-50',
                  )}
                >
                  {k === 'P' ? <Quote className="size-3.5" /> : <Lightbulb className="size-3.5" />}
                  {k === 'P' ? t('Proverbe') : t('Idée')}
                </span>
              ))}
              <span className="text-sm text-slate-400">…</span>
            </div>
          )}
          {pattern.length > 0 && (
            <p className="mt-3 text-sm text-slate-500">
              {d.everyNContents === 1
                ? t('Une de ces diapositives est intercalée après chaque annonce, pendant {s} secondes.', { s: d.durationSec })
                : t('Une de ces diapositives est intercalée toutes les {n} annonces, pendant {s} secondes.', { n: d.everyNContents, s: d.durationSec })}
            </p>
          )}
        </div>

        <div className="mt-6">
          <Button loading={saving} onClick={() => void submit()}>
            <Save className="size-4" /> {t('Enregistrer')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
