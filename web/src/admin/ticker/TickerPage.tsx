/**
 * Gestion du bandeau défilant : ajout, modification, ordre, activation,
 * dates de validité, avec un aperçu du bandeau tel qu'il défile à l'écran.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Power, PowerOff, Trash2 } from 'lucide-react';
import {
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  TICKER_MAX_LENGTH,
  tickerInputSchema,
  type Language,
  type TargetMode,
  type TickerInput,
  type TickerMessageDto,
  type TickerSettingsDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { Ticker, TICKER_HEIGHT } from '../../player/Ticker';
import { isActive } from '../../player/useNow';
import { cn } from '../../slides/parts';
import { toDateTimeInput } from '../announcements/formState';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';
import { useOrg } from '../org';
import { TargetField } from '../ZoneTargetField';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { useT } from '../i18n';

// --- Formulaire d'un message ---------------------------------------------------
interface Draft {
  text: string;
  language: Language;
  active: boolean;
  startAt: string;
  endAt: string;
  targetMode: TargetMode;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  organizationIds: string[];
}
const emptyDraft = (): Draft => ({ text: '', language: 'fr', active: true, startAt: '', endAt: '', targetMode: 'ENTITY', areaIds: [], zoneIds: [], locationIds: [], organizationIds: [] });
const fromDto = (m: TickerMessageDto): Draft => ({
  text: m.text,
  language: m.language,
  active: m.active,
  startAt: toDateTimeInput(m.startAt),
  endAt: toDateTimeInput(m.endAt),
  targetMode: m.targetMode,
  areaIds: m.areaIds,
  zoneIds: m.zoneIds,
  locationIds: m.locationIds,
  organizationIds: m.organizationIds,
});
const toIso = (v: string) => (v ? new Date(v).toISOString() : null);
const toInput = (d: Draft): TickerInput => ({ ...d, startAt: toIso(d.startAt), endAt: toIso(d.endAt) });

function MessageForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  submitLabel: string;
  onSubmit: (input: TickerInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { t } = useT();
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const input = toInput(draft);
    const parsed = tickerInputSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setSaving(true);
    try {
      await onSubmit(input);
      if (!onCancel) setDraft(emptyDraft()); // formulaire d'ajout : on le vide
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setError(err.message);
      } else setError('Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 md:grid-cols-[1fr_200px]">
        <Field label={t('Message')} required error={errors.text} hint={`${draft.text.length}/${TICKER_MAX_LENGTH} – ${t('une phrase courte se lit mieux')}`}>
          <input dir="auto" value={draft.text} onChange={(e) => set({ text: e.target.value })} className={inputClass(!!errors.text)} placeholder={t('Ex. Rappel : le port des EPI est obligatoire.')} />
        </Field>
        <Field label={t('Langue du message')}>
          <select value={draft.language} onChange={(e) => set({ language: e.target.value as Language })} className={inputClass()}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {t(LANGUAGE_LABELS[l])}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <Field label={t('Afficher à partir du')} error={errors.startAt} hint={t('Vide : tout de suite')}>
          <input type="datetime-local" value={draft.startAt} onChange={(e) => set({ startAt: e.target.value })} className={inputClass(!!errors.startAt)} />
        </Field>
        <Field label={t('Jusqu’au')} error={errors.endAt} hint={t('Vide : sans fin')}>
          <input type="datetime-local" value={draft.endAt} onChange={(e) => set({ endAt: e.target.value })} className={inputClass(!!errors.endAt)} />
        </Field>
        <label className="flex items-center gap-2 pb-7 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} className="size-4 accent-brand" />
          {t('Activé')}
        </label>
      </div>
      <TargetField value={draft} onChange={set} perms={['ticker.manage']} errors={errors} />
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {onCancel ? null : <Plus className="size-4" />} {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t('Annuler')}
          </Button>
        )}
      </div>
    </form>
  );
}

// --- Aperçu du bandeau (même composant que sur les écrans, réduit) ---------------
function TickerPreview({ messages }: { messages: TickerMessageDto[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setScale(box.clientWidth / 1920));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={boxRef} className="relative w-full overflow-hidden rounded-lg" style={{ height: TICKER_HEIGHT * scale }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ width: 1920, transform: `scale(${scale})` }}>
        <Ticker messages={messages} />
      </div>
    </div>
  );
}

// --- État de diffusion d'un message -------------------------------------------
function StateBadge({ m, now }: { m: TickerMessageDto; now: Date }) {
  const { t } = useT();
  if (!m.active) return <Badge className="bg-slate-100 text-slate-500">{t('Désactivé')}</Badge>;
  if (m.startAt && new Date(m.startAt) > now) return <Badge className="bg-sky-100 text-sky-800">{t('Programmé')}</Badge>;
  if (m.endAt && new Date(m.endAt) < now) return <Badge className="bg-slate-100 text-slate-500">{t('Expiré')}</Badge>;
  return <Badge className="bg-emerald-600 text-white">{t('À l’écran')}</Badge>;
}

// --- Page ---------------------------------------------------------------------
export function TickerPage() {
  const [items, setItems] = useState<TickerMessageDto[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const { t, fmtDate: fmt } = useT();
  const { can } = useOrg();
  const now = new Date();

  // Bandeau complet : activé ou retiré de tous les écrans de l'entité.
  const [settings, setSettings] = useState<TickerSettingsDto | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  async function setTickerEnabled(enabled: boolean) {
    if (!enabled && !window.confirm(t('Retirer complètement le bandeau défilant de tous les écrans de l’entité ? Les messages sont conservés.'))) return;
    setSavingSettings(true);
    setMessage(null);
    try {
      setSettings(await api<TickerSettingsDto>('/ticker/settings', { method: 'PUT', body: { enabled } }));
      setMessage({ kind: 'success', text: enabled ? t('Bandeau défilant activé : il réapparaît sur les écrans.') : t('Bandeau défilant désactivé : il a disparu des écrans.') });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : t('Action impossible') });
    } finally {
      setSavingSettings(false);
    }
  }

  const load = useCallback(async () => {
    try {
      void api<TickerSettingsDto>('/ticker/settings').then(setSettings).catch(() => undefined);
      setItems(await api<TickerMessageDto[]>('/ticker'));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Chargement impossible' });
      setItems([]);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const live = useMemo(() => (items ?? []).filter((m) => m.active && isActive(new Date(), m.startAt, m.endAt)), [items]);

  async function run(action: () => Promise<unknown>, success?: string) {
    setMessage(null);
    try {
      await action();
      if (success) setMessage({ kind: 'success', text: success });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Action impossible' });
    }
  }

  // Sélection multiple : activer / désactiver plusieurs messages en une fois (ceux que l'on gère).
  const selection = useSelection(useMemo(() => (items ?? []).filter((m) => m.can.edit).map((m) => m.id), [items]));
  const [bulkBusy, setBulkBusy] = useState(false);
  async function setEnabled(ids: string[], enabled: boolean) {
    setBulkBusy(true);
    setMessage(null);
    try {
      setMessage({ kind: 'success', text: await applyEnabled('/ticker/bulk-enabled', ids, enabled, t) });
      selection.clear();
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : t('Action impossible') });
    } finally {
      setBulkBusy(false);
    }
  }
  const toggle = (m: TickerMessageDto) => setEnabled([m.id], !m.active);

  const move = (index: number, delta: -1 | 1) => {
    if (!items) return;
    const ids = items.map((m) => m.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved!);
    // Affichage immédiat, puis enregistrement.
    setItems(ids.map((id) => items.find((m) => m.id === id)!));
    void run(() => api('/ticker/order', { method: 'PUT', body: { ids } }));
  };

  const remove = (m: TickerMessageDto) => {
    if (!window.confirm(t('Supprimer le message « {text} » ?', { text: m.text }))) return;
    void run(() => api(`/ticker/${m.id}`, { method: 'DELETE' }), t('Message supprimé.'));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Bandeau défilant')}</h1>
        <p className="text-sm text-slate-500">{t('Messages courts qui défilent en boucle en bas des écrans. Les changements sont diffusés immédiatement.')}</p>
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {settings && (
        <section
          className={cn(
            'flex flex-wrap items-center gap-4 rounded-xl border p-5',
            settings.enabled ? 'border-emerald-200 bg-emerald-50' : 'border-amber-300 bg-amber-50',
          )}
        >
          {settings.enabled ? <Power className="size-8 shrink-0 text-emerald-600" /> : <PowerOff className="size-8 shrink-0 text-amber-700" />}
          <div className="min-w-0 flex-1">
            <p className={cn('font-bold', settings.enabled ? 'text-emerald-800' : 'text-amber-900')}>
              {settings.enabled ? t('Bandeau défilant activé sur les écrans') : t('Bandeau défilant désactivé sur tous les écrans')}
            </p>
            <p className="text-sm text-slate-600">
              {settings.enabled
                ? t('Les messages actifs défilent en bas de tous les écrans de l’entité.')
                : t('Le bandeau n’apparaît plus : les annonces occupent toute la hauteur. Les messages sont conservés.')}
            </p>
          </div>
          {settings.canManage ? (
            <Button variant={settings.enabled ? 'secondary' : 'success'} loading={savingSettings} onClick={() => void setTickerEnabled(!settings.enabled)}>
              {settings.enabled ? <PowerOff className="size-4" /> : <Power className="size-4" />}
              {settings.enabled ? t('Désactiver le bandeau') : t('Activer le bandeau')}
            </Button>
          ) : (
            <span className="text-xs text-slate-500">{t('Réservé aux personnes qui gèrent le bandeau de toute l’entité')}</span>
          )}
        </section>
      )}

      <Card title={t('Aperçu – {n} message(s) à l’écran maintenant', { n: settings?.enabled === false ? 0 : live.length })}>
        {settings?.enabled === false ? (
          <p className="py-6 text-center text-sm text-amber-800">{t('Bandeau désactivé : rien ne défile sur les écrans.')}</p>
        ) : (
          <div dir="ltr">
            <TickerPreview messages={live} />
          </div>
        )}
      </Card>

      {can('ticker.manage') && (
      <Card title={t('Nouveau message')}>
        <MessageForm
          initial={emptyDraft()}
          submitLabel={t('Ajouter au bandeau')}
          onSubmit={async (input) => {
            // Une erreur ici remonte au formulaire (affichée sous les champs, saisie conservée).
            await api('/ticker', { method: 'POST', body: input });
            await run(async () => undefined, t('Message ajouté au bandeau.'));
          }}
        />
      </Card>
      )}

      <Card title={t('Messages (dans l’ordre de défilement)')}>
        {items === null ? (
          <Spinner />
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">{t('Aucun message.')}</p>
        ) : (
          <div className="space-y-3">
          <BulkBar selection={selection} onApply={setEnabled} busy={bulkBusy} />
          <ul className="divide-y divide-slate-100">
            {items.map((m, i) =>
              editingId === m.id ? (
                <li key={m.id} className="py-4">
                  <MessageForm
                    initial={fromDto(m)}
                    submitLabel={t('Enregistrer')}
                    onCancel={() => setEditingId(null)}
                    onSubmit={async (input) => {
                      await api(`/ticker/${m.id}`, { method: 'PUT', body: input });
                      setEditingId(null);
                      await run(async () => undefined, t('Message modifié.'));
                    }}
                  />
                </li>
              ) : (
                <li key={m.id} className={cn('flex items-center gap-3 py-3', !m.active && 'opacity-60', selection.has(m.id) && 'bg-brand/5')}>
                  <SelectBox checked={selection.has(m.id)} onChange={() => selection.toggle(m.id)} disabled={!m.can.edit} label={t('Sélectionner « {title} »', { title: m.text })} />
                  <div className="flex flex-col">
                    <button type="button" disabled={i === 0 || !m.can.edit} onClick={() => move(i, -1)} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:invisible" aria-label={t('Monter')}>
                      <ArrowUp className="size-4" />
                    </button>
                    <button type="button" disabled={i === items.length - 1 || !m.can.edit} onClick={() => move(i, 1)} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:invisible" aria-label={t('Descendre')}>
                      <ArrowDown className="size-4" />
                    </button>
                  </div>

                  {/* Interrupteur d'activation */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={m.active}
                    aria-label={m.active ? t('Désactiver') : t('Activer')}
                    onClick={() => void toggle(m)}
                    disabled={!m.can.edit}
                    className={cn('relative h-6 w-11 shrink-0 rounded-full transition', m.active ? 'bg-brand' : 'bg-slate-300')}
                  >
                    <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', m.active ? 'start-[22px]' : 'start-0.5')} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div dir="auto" className="truncate font-medium text-slate-800">{m.text}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <StateBadge m={m} now={now} />
                      <span className="uppercase">{m.language}</span>
                      {m.targetMode === 'ZONES' && <span>· {t('{n} lieu(x)', { n: m.areaIds.length + m.zoneIds.length + m.locationIds.length })}</span>}
                      {m.targetMode === 'GROUP' && <span className="font-semibold text-indigo-700">· {t('Message de groupe')}</span>}
                      {(m.startAt || m.endAt) && (
                        <span>
                          {m.startAt ? `${t('du {date}', { date: fmt(m.startAt) })} ` : ''}
                          {m.endAt ? t('jusqu’au {date}', { date: fmt(m.endAt) }) : t('sans fin')}
                        </span>
                      )}
                    </div>
                  </div>

                  {m.can.edit && (
                    <>
                      <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={() => setEditingId(m.id)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} onClick={() => remove(m)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </>
                  )}
                </li>
              ),
            )}
          </ul>
          </div>
        )}
      </Card>
    </div>
  );
}
