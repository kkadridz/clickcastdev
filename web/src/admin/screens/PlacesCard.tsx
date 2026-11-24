/**
 * Lieux de l'entité : Area → Zone → Emplacement exact.
 *  - Areas : création, renommage, suppression (quand elle ne contient plus de zone).
 *  - Zones : création dans une area, renommage, déplacement dans une autre area,
 *    planning de veille, suppression.
 *  - Emplacements exacts : création dans une zone, renommage, suppression.
 * Chaque niveau peut être prévisualisé (contenu affiché par ses écrans).
 */
import { useState, type FormEvent, type ReactNode } from 'react';
import { Check, Eye, Layers, MapPin, Moon, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { PlacesDto, SleepScheduleDto, ZoneDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Button, Card, inputClass, Spinner } from '../ui';

type Message = { kind: 'success' | 'error'; text: string };
type Editing = { kind: 'area' | 'zone' | 'location'; id: string; name: string } | null;

/** Aperçu : area (area:<id>), zone, emplacement (loc:<id>), "none" ou "all". */
export const previewUrl = (orgId: string, place: string) => `/player/?preview=${encodeURIComponent(place)}&org=${orgId}&pending=1`;

export function PlacesCard({
  places,
  schedules,
  canManage,
  onPlaces,
  onChanged,
  onMessage,
}: {
  places: PlacesDto | null;
  schedules: SleepScheduleDto[];
  canManage: boolean;
  /** Nouvelle version des lieux renvoyée par le serveur. */
  onPlaces: (p: PlacesDto) => void;
  /** Recharger lieux et écrans (après une modification de zone). */
  onChanged: () => void;
  onMessage: (m: Message) => void;
}) {
  const { t } = useT();
  const { org } = useOrg();
  const [editing, setEditing] = useState<Editing>(null);
  const [newArea, setNewArea] = useState('');
  const [newZone, setNewZone] = useState<Record<string, string>>({});
  const [newLocation, setNewLocation] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function run<T>(action: () => Promise<T>, after: (r: T) => void, success?: string) {
    setBusy(true);
    try {
      after(await action());
      if (success) onMessage({ kind: 'success', text: success });
    } catch (err) {
      onMessage({ kind: 'error', text: err instanceof ApiError ? (Object.values(err.fields)[0] ?? err.message) : t('Modification impossible') });
    } finally {
      setBusy(false);
    }
  }

  // --- Areas ---
  const addArea = (e: FormEvent) => {
    e.preventDefault();
    if (!newArea.trim()) return;
    void run(() => api<PlacesDto>('/areas', { method: 'POST', body: { name: newArea.trim() } }), (p) => {
      onPlaces(p);
      setNewArea('');
    });
  };
  const renameArea = (id: string, name: string, description: string | null) =>
    run(() => api<PlacesDto>(`/areas/${id}`, { method: 'PUT', body: { name, description } }), (p) => {
      onPlaces(p);
      setEditing(null);
    });
  const removeArea = (id: string, name: string) => {
    if (!window.confirm(t('Supprimer l’area « {name} » ?', { name }))) return;
    void run(() => api<PlacesDto>(`/areas/${id}`, { method: 'DELETE' }), onPlaces, t('Area « {name} » supprimée.', { name }));
  };

  // --- Zones (la modification envoie toujours la zone complète) ---
  const saveZone = (z: ZoneDto, patch: { name?: string; areaId?: string; sleepScheduleId?: string | null }) =>
    run(
      () =>
        api(`/zones/${z.id}`, {
          method: 'PUT',
          body: {
            areaId: patch.areaId ?? z.areaId,
            name: patch.name ?? z.name,
            description: z.description,
            sleepScheduleId: 'sleepScheduleId' in patch ? patch.sleepScheduleId : (z.sleepSchedule?.id ?? null),
          },
        }),
      () => {
        setEditing(null);
        onChanged();
      },
    );
  const addZone = (areaId: string) => {
    const name = (newZone[areaId] ?? '').trim();
    if (!name) return;
    void run(() => api('/zones', { method: 'POST', body: { areaId, name } }), () => {
      setNewZone({ ...newZone, [areaId]: '' });
      onChanged();
    });
  };
  const removeZone = (z: ZoneDto) => {
    const warning = z.screenCount ? ` ${t('Ses {n} écran(s) n’auront plus de zone.', { n: z.screenCount })}` : '';
    if (!window.confirm(`${t('Supprimer la zone « {name} » ?', { name: z.name })}${warning}`)) return;
    void run(
      () => api<{ orphanContents: number }>(`/zones/${z.id}`, { method: 'DELETE' }),
      ({ orphanContents }) => {
        onMessage({
          kind: orphanContents ? 'error' : 'success',
          text: orphanContents
            ? t('Zone supprimée. Attention : {n} contenu(s) ne visai(en)t que cette zone et ne sont plus diffusés nulle part.', { n: orphanContents })
            : t('Zone « {name} » supprimée.', { name: z.name }),
        });
        onChanged();
      },
    );
  };

  // --- Emplacements exacts ---
  const addLocation = (zoneId: string) => {
    const name = (newLocation[zoneId] ?? '').trim();
    if (!name) return;
    void run(() => api<PlacesDto>('/locations', { method: 'POST', body: { zoneId, name } }), (p) => {
      onPlaces(p);
      setNewLocation({ ...newLocation, [zoneId]: '' });
    });
  };
  const renameLocation = (id: string, zoneId: string, name: string) =>
    run(() => api<PlacesDto>(`/locations/${id}`, { method: 'PUT', body: { zoneId, name } }), (p) => {
      onPlaces(p);
      setEditing(null);
    });
  const removeLocation = (id: string, name: string) => {
    if (!window.confirm(t('Supprimer l’emplacement « {name} » ?', { name }))) return;
    void run(() => api<PlacesDto>(`/locations/${id}`, { method: 'DELETE' }), (p) => {
      onPlaces(p);
      onChanged();
    });
  };

  /** Petit formulaire de renommage en ligne. */
  const renameForm = (onSave: (name: string) => void) =>
    editing && (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (editing.name.trim()) onSave(editing.name.trim());
        }}
        className="flex min-w-0 flex-1 items-center gap-1"
      >
        <input autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputClass() + ' py-1'} />
        <button type="submit" disabled={busy} title={t('Enregistrer')} className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50">
          <Check className="size-4" />
        </button>
        <button type="button" title={t('Annuler')} onClick={() => setEditing(null)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
          <X className="size-4" />
        </button>
      </form>
    );

  const iconButton = (title: string, onClick: () => void, icon: ReactNode, danger = false) => (
    <button type="button" title={title} aria-label={title} disabled={busy} onClick={onClick} className={`rounded-lg p-1.5 ${danger ? 'text-red-500 hover:bg-red-50' : 'text-slate-500 hover:bg-slate-100'}`}>
      {icon}
    </button>
  );
  const previewLink = (place: string, title: string) => (
    <a href={previewUrl(org.id, place)} target="_blank" rel="noreferrer" title={title} aria-label={title} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
      <Eye className="size-4" />
    </a>
  );
  const addForm = (value: string, onChange: (v: string) => void, onSubmit: () => void, placeholder: string, small = false) =>
    canManage && (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex items-center gap-1"
      >
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={inputClass() + (small ? ' w-44 py-1 text-xs' : ' w-56 py-1.5')} />
        <button type="submit" disabled={busy || !value.trim()} title={placeholder} aria-label={placeholder} className="rounded-lg bg-brand p-1.5 text-white disabled:opacity-40">
          <Plus className="size-4" />
        </button>
      </form>
    );

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Layers className="size-4" /> {t('Lieux : areas, zones et emplacements')}
        </span>
      }
      actions={
        <a href={previewUrl(org.id, 'all')} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-brand hover:underline">
          <Eye className="size-4" /> {t('Prévisualiser tout le contenu')}
        </a>
      }
    >
      {places === null ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-500">{t('Chaque entité contient des areas, chaque area des zones, chaque zone des emplacements exacts. Les contenus peuvent viser n’importe lequel de ces niveaux.')}</p>
          {places.areas.length === 0 && <p className="text-sm text-slate-400">{t('Aucune area : créez-en une pour commencer.')}</p>}

          {places.areas.map((area) => {
            const zones = places.zones.filter((z) => z.areaId === area.id);
            return (
              <section key={area.id} className="rounded-xl border border-slate-200">
                {/* Area */}
                <header className="flex flex-wrap items-center gap-2 rounded-t-xl bg-slate-50 px-4 py-2.5">
                  <Layers className="size-4 text-brand" />
                  {editing?.kind === 'area' && editing.id === area.id ? (
                    renameForm((name) => void renameArea(area.id, name, area.description))
                  ) : (
                    <>
                      <span className="font-bold text-slate-800">{area.name}</span>
                      <span className="text-xs text-slate-500">
                        {t('{z} zone(s) · {n} écran(s)', { z: area.zoneCount, n: area.screenCount })}
                      </span>
                      <span className="flex-1" />
                      {previewLink(`area:${area.id}`, t('Prévisualiser cette area'))}
                      {canManage && iconButton(t('Renommer'), () => setEditing({ kind: 'area', id: area.id, name: area.name }), <Pencil className="size-4" />)}
                      {canManage && zones.length === 0 && iconButton(t('Supprimer'), () => removeArea(area.id, area.name), <Trash2 className="size-4" />, true)}
                    </>
                  )}
                </header>

                {/* Zones de l'area */}
                <ul className="divide-y divide-slate-100">
                  {zones.map((z) => {
                    const locations = places.locations.filter((l) => l.zoneId === z.id);
                    return (
                      <li key={z.id} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {editing?.kind === 'zone' && editing.id === z.id ? (
                            renameForm((name) => void saveZone(z, { name }))
                          ) : (
                            <>
                              <span className="font-semibold text-slate-800">{z.name}</span>
                              <span className="text-xs text-slate-500">{t('{n} écran(s)', { n: z.screenCount })}</span>
                              <span className="flex-1" />
                              <label className="flex items-center gap-1 text-xs text-slate-500">
                                <Moon className="size-3.5" />
                                <select
                                  disabled={!canManage || busy}
                                  value={z.sleepSchedule?.id ?? ''}
                                  onChange={(e) => void saveZone(z, { sleepScheduleId: e.target.value || null })}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs disabled:bg-transparent"
                                  aria-label={t('Planning de veille de la zone {name}', { name: z.name })}
                                >
                                  <option value="">{t('Toujours allumé')}</option>
                                  {schedules.map((s) => (
                                    <option key={s.id} value={s.id}>
                                      {s.name}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              {canManage && places.areas.length > 1 && (
                                <select
                                  value={z.areaId}
                                  disabled={busy}
                                  onChange={(e) => void saveZone(z, { areaId: e.target.value })}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs"
                                  aria-label={t('Area de la zone {name}', { name: z.name })}
                                  title={t('Déplacer dans une autre area')}
                                >
                                  {places.areas.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.name}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {previewLink(z.id, t('Prévisualiser cette zone'))}
                              {canManage && iconButton(t('Renommer'), () => setEditing({ kind: 'zone', id: z.id, name: z.name }), <Pencil className="size-4" />)}
                              {canManage && iconButton(t('Supprimer'), () => removeZone(z), <Trash2 className="size-4" />, true)}
                            </>
                          )}
                        </div>

                        {/* Emplacements exacts de la zone */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 ps-4">
                          {locations.map((l) =>
                            editing?.kind === 'location' && editing.id === l.id ? (
                              <div key={l.id} className="w-72">
                                {renameForm((name) => void renameLocation(l.id, z.id, name))}
                              </div>
                            ) : (
                              <span key={l.id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-0.5 ps-2.5 pe-1 text-xs text-slate-700">
                                <MapPin className="size-3 text-gold-dark" /> {l.name}
                                <span className="text-slate-400">· {l.screenCount}</span>
                                <a href={previewUrl(org.id, `loc:${l.id}`)} target="_blank" rel="noreferrer" title={t('Prévisualiser cet emplacement')} className="rounded-full p-1 text-slate-400 hover:bg-slate-100">
                                  <Eye className="size-3" />
                                </a>
                                {canManage && (
                                  <>
                                    <button type="button" title={t('Renommer')} onClick={() => setEditing({ kind: 'location', id: l.id, name: l.name })} className="rounded-full p-1 text-slate-400 hover:bg-slate-100">
                                      <Pencil className="size-3" />
                                    </button>
                                    <button type="button" title={t('Supprimer')} onClick={() => removeLocation(l.id, l.name)} className="rounded-full p-1 text-red-400 hover:bg-red-50">
                                      <X className="size-3" />
                                    </button>
                                  </>
                                )}
                              </span>
                            ),
                          )}
                          {locations.length === 0 && !canManage && <span className="text-xs text-slate-400">{t('Aucun emplacement exact')}</span>}
                          {addForm(newLocation[z.id] ?? '', (v) => setNewLocation({ ...newLocation, [z.id]: v }), () => addLocation(z.id), t('Nouvel emplacement'), true)}
                        </div>
                      </li>
                    );
                  })}
                  {zones.length === 0 && <li className="px-4 py-3 text-sm text-slate-400">{t('Aucune zone dans cette area.')}</li>}
                </ul>
                {canManage && (
                  <div className="border-t border-slate-100 px-4 py-2.5">
                    {addForm(newZone[area.id] ?? '', (v) => setNewZone({ ...newZone, [area.id]: v }), () => addZone(area.id), t('Nouvelle zone'))}
                  </div>
                )}
              </section>
            );
          })}

          {canManage && (
            <form onSubmit={addArea} className="flex items-center gap-2">
              <input value={newArea} onChange={(e) => setNewArea(e.target.value)} placeholder={t('Nouvelle area (ex. Usine, Administration)')} className={inputClass() + ' max-w-sm'} />
              <Button type="submit" disabled={busy || !newArea.trim()}>
                <Plus className="size-4" /> {t('Ajouter l’area')}
              </Button>
            </form>
          )}
        </div>
      )}
    </Card>
  );
}
