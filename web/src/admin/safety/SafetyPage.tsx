/**
 * Compteurs « X jours sans accident » : un compteur général pour l'entité et,
 * au besoin, un compteur par area, zone ou emplacement exact. Chaque écran
 * affiche le compteur du lieu le plus précis qui le concerne.
 *
 * Pour chaque compteur : déclaration d'un accident (remise à zéro), correction
 * de la date et du record, affichage sur les écrans. Un responsable limité à
 * certains lieux ne modifie que les compteurs de ses lieux.
 */
import { useCallback, useEffect, useState } from 'react';
import { Layers, MapPin, Plus, Power, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { buildPlacesIndex, fieldErrors, safetySchema, type PlaceKind, type SafetyDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { toDateInput } from '../announcements/formState';
import { useAccess } from '../auth';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { useOrg } from '../org';
import { usePlaces } from '../realtime';
import { useT } from '../i18n';
import { Alert, Button, Card, Field, Spinner, inputClass } from '../ui';

type Message = { kind: 'success' | 'error'; text: string } | null;

export function SafetyPage() {
  const { t } = useT();
  const { org, can } = useOrg();
  const access = useAccess();
  const { places } = usePlaces();
  const [counters, setCounters] = useState<SafetyDto[] | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [newPlace, setNewPlace] = useState('');

  const load = useCallback(() => {
    api<SafetyDto[]>('/safety')
      .then(setCounters)
      .catch((e) => setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Chargement impossible') }));
  }, [t]);
  useEffect(load, [load]);

  // Activer / désactiver l'affichage de plusieurs compteurs (ceux que l'on gère).
  const selection = useSelection((counters ?? []).filter((c) => c.canManage).map((c) => c.id));
  const [bulkBusy, setBulkBusy] = useState(false);
  async function setEnabled(ids: string[], enabled: boolean) {
    setBulkBusy(true);
    setMessage(null);
    try {
      setMessage({ kind: 'success', text: await applyEnabled('/safety/bulk-enabled', ids, enabled, t) });
      selection.clear();
      load();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Action impossible') });
    } finally {
      setBulkBusy(false);
    }
  }

  if (places) access.withPlaces(buildPlacesIndex(places.zones, places.locations));

  /** Nom lisible d'un lieu : « Area », « Area › Zone », « Zone › Emplacement ». */
  const placeName = (c: Pick<SafetyDto, 'placeKind' | 'placeId'>) => {
    if (c.placeKind === 'ENTITY') return t('Toute l’entité ({name})', { name: org.name });
    if (!places) return '…';
    const areaName = (id?: string) => places.areas.find((a) => a.id === id)?.name ?? '?';
    const zone = (id?: string | null) => places.zones.find((z) => z.id === id);
    if (c.placeKind === 'area') return areaName(c.placeId ?? '');
    if (c.placeKind === 'zone') return `${areaName(zone(c.placeId)?.areaId)} › ${zone(c.placeId)?.name ?? '?'}`;
    const loc = places.locations.find((l) => l.id === c.placeId);
    return `${zone(loc?.zoneId)?.name ?? '?'} › ${loc?.name ?? '?'}`;
  };

  // Lieux sans compteur, que l'utilisateur peut gérer : « area:<id> », « zone:<id> », « location:<id> ».
  const taken = new Set((counters ?? []).map((c) => `${c.placeKind}:${c.placeId}`));
  const usable = (kind: PlaceKind, id: string) => !taken.has(`${kind}:${id}`) && access.coversPlace('safety.manage', org.id, kind, id);

  async function addCounter() {
    const [placeKind, placeId] = newPlace.split(':');
    if (!placeKind || !placeId) return;
    try {
      await api('/safety', { method: 'POST', body: { placeKind, placeId } });
      setNewPlace('');
      setMessage({ kind: 'success', text: t('Compteur ajouté : il part d’aujourd’hui (0 jour). Corrigez la date du dernier accident si besoin.') });
      load();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Ajout impossible') });
    }
  }

  if (!counters) return <Spinner />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">
          {t('Jours sans accident')} · {org.name}
        </h1>
        <p className="text-sm text-slate-500">
          {t('Chaque écran affiche le compteur du lieu le plus précis qui le concerne (emplacement, zone, puis area), sinon le compteur général de l’entité. Les compteurs augmentent automatiquement chaque jour à minuit.')}
        </p>
      </div>
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <BulkBar selection={selection} onApply={setEnabled} busy={bulkBusy} />

      {counters.map((c) => (
        <CounterCard
          key={c.id}
          counter={c}
          name={placeName(c)}
          onChanged={load}
          onMessage={setMessage}
          selected={selection.has(c.id)}
          onSelect={() => selection.toggle(c.id)}
          onToggle={() => void setEnabled([c.id], !c.visible)}
        />
      ))}

      {can('safety.manage') && places && (
        <Card title={t('Ajouter un compteur pour un lieu')}>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t('Lieu')} className="min-w-72 flex-1" hint={t('Area, zone ou emplacement exact qui aura son propre compteur')}>
              <select value={newPlace} onChange={(e) => setNewPlace(e.target.value)} className={inputClass()}>
                <option value="">{t('— Choisir un lieu —')}</option>
                {places.areas.map((a) => (
                  <optgroup key={a.id} label={a.name}>
                    {usable('area', a.id) && <option value={`area:${a.id}`}>{t('{name} (toute l’area)', { name: a.name })}</option>}
                    {places.zones
                      .filter((z) => z.areaId === a.id)
                      .flatMap((z) => [
                        usable('zone', z.id) && (
                          <option key={z.id} value={`zone:${z.id}`}>
                            {`${a.name} › ${z.name}`}
                          </option>
                        ),
                        ...places.locations
                          .filter((l) => l.zoneId === z.id && usable('location', l.id))
                          .map((l) => (
                            <option key={l.id} value={`location:${l.id}`}>
                              {`${a.name} › ${z.name} › ${l.name}`}
                            </option>
                          )),
                      ])}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Button disabled={!newPlace} onClick={() => void addCounter()}>
              <Plus className="size-4" /> {t('Ajouter le compteur')}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}

/** Un compteur : affichage, déclaration d'accident, correction. */
function CounterCard({
  counter,
  name,
  onChanged,
  onMessage,
  selected,
  onSelect,
  onToggle,
}: {
  counter: SafetyDto;
  name: string;
  onChanged: () => void;
  onMessage: (m: Message) => void;
  selected: boolean;
  onSelect: () => void;
  onToggle: () => void;
}) {
  const { t, fmtDate } = useT();
  const [form, setForm] = useState({ lastAccidentAt: toDateInput(counter.lastAccidentAt), recordDays: String(counter.recordDays), visible: counter.visible });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(
    () => setForm({ lastAccidentAt: toDateInput(counter.lastAccidentAt), recordDays: String(counter.recordDays), visible: counter.visible }),
    [counter],
  );
  const general = counter.placeKind === 'ENTITY';
  const record = Math.max(counter.recordDays, counter.currentDays);
  const Icon = general ? ShieldCheck : counter.placeKind === 'location' ? MapPin : Layers;

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      onMessage({ kind: 'success', text: success });
      onChanged();
    } catch (e) {
      onMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Action impossible') });
    } finally {
      setBusy(false);
    }
  }

  function save() {
    const body = {
      lastAccidentAt: form.lastAccidentAt ? new Date(`${form.lastAccidentAt}T00:00`).toISOString() : '',
      recordDays: Number(form.recordDays),
      visible: form.visible,
    };
    const parsed = safetySchema.safeParse(body);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    void run(async () => {
      await api(`/safety/${counter.id}`, { method: 'PUT', body: parsed.data });
      setEditing(false);
    }, t('Compteur enregistré : les écrans se mettent à jour.'));
  }

  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs ${selected ? 'ring-2 ring-brand/50' : ''}`}>
      <div
        className={`flex flex-wrap items-center gap-6 p-6 text-white ${general ? 'bg-gradient-to-br from-emerald-600 to-emerald-800' : 'bg-gradient-to-br from-teal-600 to-teal-800'} ${counter.visible ? '' : 'opacity-60 grayscale'}`}
      >
        {counter.canManage && <SelectBox checked={selected} onChange={onSelect} label={t('Sélectionner le compteur de « {name} »', { name })} />}
        <Icon className="size-14 shrink-0" strokeWidth={1.6} />
        <div className="min-w-0">
          <div className="text-sm font-semibold tracking-wide uppercase opacity-85">{general ? t('Compteur général') : t('Compteur du lieu')}</div>
          <div className="text-xl font-bold">{name}</div>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-6xl font-extrabold tabular-nums">{counter.currentDays}</span>
          <span className="text-lg font-semibold">{t('jours sans accident')}</span>
        </div>
        <div className="ms-auto text-end">
          <div className="text-xs tracking-wide uppercase opacity-80">{t('Record')}</div>
          <div className="text-3xl font-extrabold tabular-nums">{record}</div>
          <div className="mt-1 text-xs opacity-80">{t('Dernier accident : {date}', { date: fmtDate(counter.lastAccidentAt, { dateStyle: 'long' }) })}</div>
          {!counter.visible && (
            <div className="mt-1 rounded bg-black/25 px-2 py-0.5 text-xs">
              {general ? t('Affichage désactivé') : t('Affichage désactivé : ses écrans affichent le compteur du lieu au-dessus')}
            </div>
          )}
        </div>
      </div>

      {counter.canManage ? (
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="danger"
              loading={busy}
              onClick={() =>
                window.confirm(t('Déclarer un accident aujourd’hui pour « {name} » ? Ce compteur repartira à 0.', { name })) &&
                void run(() => api(`/safety/${counter.id}/accident`, { method: 'POST' }), t('Accident enregistré : le compteur est reparti à 0.'))
              }
            >
              <ShieldAlert className="size-4" /> {t('Déclarer un accident aujourd’hui')}
            </Button>
            <Button variant="secondary" onClick={() => setEditing((e) => !e)}>
              {t('Corriger le compteur')}
            </Button>
            <Button variant="secondary" className={counter.visible ? 'text-amber-700' : 'text-emerald-700'} onClick={onToggle}>
              <Power className="size-4" /> {counter.visible ? t('Désactiver l’affichage') : t('Activer l’affichage')}
            </Button>
            {!general && (
              <Button
                variant="ghost"
                className="text-red-600 hover:bg-red-50"
                onClick={() =>
                  window.confirm(t('Supprimer le compteur de « {name} » ? Ses écrans afficheront le compteur du lieu au-dessus.', { name })) &&
                  void run(() => api(`/safety/${counter.id}`, { method: 'DELETE' }), t('Compteur supprimé.'))
                }
              >
                <Trash2 className="size-4" /> {t('Supprimer')}
              </Button>
            )}
          </div>
          {editing && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('Date du dernier accident')} required error={errors.lastAccidentAt}>
                  <input type="date" value={form.lastAccidentAt} onChange={(e) => setForm({ ...form, lastAccidentAt: e.target.value })} className={inputClass(!!errors.lastAccidentAt)} />
                </Field>
                <Field label={t('Record (jours)')} error={errors.recordDays}>
                  <input type="number" min={0} value={form.recordDays} onChange={(e) => setForm({ ...form, recordDays: e.target.value })} className={inputClass(!!errors.recordDays)} />
                </Field>
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-700">
                <input type="checkbox" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} className="size-4 accent-brand" />
                {t('Afficher le compteur sur les écrans')}
              </label>
              <Button className="mt-4" loading={busy} onClick={save}>
                {t('Enregistrer')}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <p className="p-5 text-sm text-slate-500">{t('Votre rôle ne permet pas de modifier ce compteur.')}</p>
      )}
    </section>
  );
}
