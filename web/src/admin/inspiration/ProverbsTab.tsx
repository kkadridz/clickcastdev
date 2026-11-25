/**
 * Onglet « Proverbes » : liste, ajout / modification, import Excel (canevas),
 * bibliothèque intégrée et citations en ligne (ZenQuotes, en anglais).
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { BookOpen, CloudDownload, FileDown, FileUp, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import {
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  PROVERB_SOURCE_LABELS,
  PROVERB_SOURCES,
  proverbSchema,
  type InspirationSettingsDto,
  type Language,
  type ProverbDto,
  type ProverbImportResult,
  type ProverbInput,
  type ProverbListDto,
  type ProverbSource,
} from '@baladna/shared';
import { api, apiDownload, ApiError, apiUpload } from '../../lib/api';
import { cn } from '../../slides/parts';
import { ProverbSlide } from '../../slides/special';
import { useT } from '../i18n';
import { ScaledSlide } from '../SlidePreview';
import { FullScreenPreviewButton } from '../FullScreenPreview';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { Alert, Badge, Button, Card, Field, inputClass, Spinner } from '../ui';
import type { SaveSettings } from './InspirationPage';

type Message = { kind: 'success' | 'error' | 'info'; text: string } | null;

export function ProverbsTab({ settings, save }: { settings: InspirationSettingsDto; save: SaveSettings }) {
  const { t, fmtDate } = useT();
  const [data, setData] = useState<ProverbListDto | null>(null);
  const [filters, setFilters] = useState<{ q: string; language: '' | Language; source: '' | ProverbSource; active: '' | '1' | '0' }>({ q: '', language: '', source: '', active: '' });
  const [editing, setEditing] = useState<ProverbDto | 'new' | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    const query = new URLSearchParams();
    if (filters.q) query.set('q', filters.q);
    if (filters.language) query.set('language', filters.language);
    if (filters.source) query.set('source', filters.source);
    if (filters.active) query.set('active', filters.active);
    api<ProverbListDto>(`/inspiration/proverbs?${query}`)
      .then(setData)
      .catch((e) => setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Chargement impossible') }));
  }, [filters, t]);
  useEffect(() => {
    const timer = setTimeout(load, 250); // recherche pendant la saisie
    return () => clearTimeout(timer);
  }, [load]);

  const importText = (r: ProverbImportResult) =>
    t('{added} ajouté(s), {duplicates} déjà présent(s), {invalid} ligne(s) ignorée(s).', { added: r.added, duplicates: r.duplicates, invalid: r.invalid });

  async function run(key: string, action: () => Promise<string>) {
    setBusy(key);
    setMessage(null);
    try {
      setMessage({ kind: 'success', text: await action() });
      load();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Opération impossible') });
    } finally {
      setBusy(null);
    }
  }

  const importExcel = (file: File | undefined) =>
    file &&
    void run('excel', async () => {
      const r = await apiUpload<ProverbImportResult>('/inspiration/proverbs/import', file);
      return `${t('Import terminé :')} ${importText(r)}`;
    });

  // Sélection multiple : activer / désactiver plusieurs proverbes en une fois.
  const selection = useSelection(data?.items.map((p) => p.id) ?? []);
  const setEnabled = (ids: string[], enabled: boolean) =>
    run('bulk', async () => {
      const text = await applyEnabled('/inspiration/proverbs/bulk-enabled', ids, enabled, t);
      selection.clear();
      return text;
    });

  async function toggle(p: ProverbDto) {
    await run(`toggle-${p.id}`, async () => {
      await api(`/inspiration/proverbs/${p.id}`, { method: 'PUT', body: { text: p.text, author: p.author, language: p.language, active: !p.active } });
      return p.active ? t('Proverbe désactivé.') : t('Proverbe activé.');
    });
  }
  async function remove(p: ProverbDto) {
    if (!confirm(t('Supprimer ce proverbe ?'))) return;
    await run(`delete-${p.id}`, async () => {
      await api(`/inspiration/proverbs/${p.id}`, { method: 'DELETE' });
      return t('Proverbe supprimé.');
    });
  }
  async function removeSource(source: ProverbSource) {
    if (!confirm(t('Supprimer tous les proverbes de la provenance « {source} » ?', { source: t(PROVERB_SOURCE_LABELS[source]) }))) return;
    await run('delete-source', async () => {
      const r = await api<{ deleted: number }>('/inspiration/proverbs/delete-source', { method: 'POST', body: { source } });
      return t('{n} proverbe(s) supprimé(s).', { n: r.deleted });
    });
  }

  return (
    <div className="space-y-6">
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {/* Sources */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title={t('Import Excel')}>
          <p className="text-sm text-slate-600">{t('Téléchargez le canevas, remplissez une ligne par proverbe (proverbe, qui l’a dit, langue), puis importez-le.')}</p>
          <div className="mt-4 flex flex-col gap-2">
            <Button variant="secondary" disabled={busy !== null} onClick={() => void run('template', async () => (await apiDownload('/inspiration/proverbs/template', 'canevas-proverbes.xlsx'), t('Canevas téléchargé.')))}>
              <FileDown className="size-4" /> {t('Télécharger le canevas')}
            </Button>
            <Button loading={busy === 'excel'} disabled={busy !== null} onClick={() => fileRef.current?.click()}>
              <FileUp className="size-4" /> {t('Importer un fichier Excel')}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                importExcel(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </Card>

        <Card title={t('Bibliothèque intégrée')}>
          <p className="text-sm text-slate-600">{t('Une sélection de proverbes en français, arabe et anglais (travail, sécurité, esprit d’équipe) pour démarrer.')}</p>
          <div className="mt-4">
            <Button
              variant="secondary"
              loading={busy === 'library'}
              disabled={busy !== null}
              onClick={() =>
                void run('library', async () => {
                  const r = await api<ProverbImportResult>('/inspiration/proverbs/library', { method: 'POST', body: {} });
                  return importText(r);
                })
              }
            >
              <BookOpen className="size-4" /> {t('Ajouter la bibliothèque')}
            </Button>
          </div>
        </Card>

        <Card title={t('Citations en ligne')}>
          <p className="text-sm text-slate-600">
            {t('Citations en anglais récupérées sur Internet (ZenQuotes.io, mention affichée sur l’écran). Il n’existe pas de source gratuite en français ou en arabe.')}
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={settings.onlineSyncEnabled}
              disabled={busy !== null}
              onChange={(e) =>
                void run('online-toggle', async () => {
                  await save({ onlineSyncEnabled: e.target.checked });
                  return e.target.checked ? t('Synchronisation quotidienne activée.') : t('Synchronisation quotidienne désactivée.');
                })
              }
              className="size-4 accent-brand"
            />
            {t('Synchroniser chaque matin')}
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              loading={busy === 'sync'}
              disabled={busy !== null}
              onClick={() =>
                void run('sync', async () => {
                  const r = await api<ProverbImportResult>('/inspiration/proverbs/sync', { method: 'POST' });
                  return importText(r);
                })
              }
            >
              <CloudDownload className="size-4" /> {t('Synchroniser maintenant')}
            </Button>
          </div>
          {settings.lastOnlineSyncAt && (
            <p className="mt-2 text-xs text-slate-400">{t('Dernière synchronisation : {date}', { date: fmtDate(settings.lastOnlineSyncAt) })}</p>
          )}
        </Card>
      </div>

      {/* Liste */}
      <Card
        title={
          data ? t('Proverbes ({active} actifs sur {total})', { active: data.activeCount, total: data.total }) : t('Proverbes')
        }
        actions={
          editing === null && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" /> {t('Ajouter un proverbe')}
            </Button>
          )
        }
      >
        <div className="space-y-4">
          {editing !== null && (
            <ProverbForm
              initial={editing === 'new' ? null : editing}
              onCancel={() => setEditing(null)}
              onSaved={(text) => {
                setEditing(null);
                setMessage({ kind: 'success', text });
                load();
              }}
            />
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                value={filters.q}
                onChange={(e) => setFilters({ ...filters, q: e.target.value })}
                placeholder={t('Rechercher un proverbe ou un auteur')}
                aria-label={t('Rechercher un proverbe ou un auteur')}
                className={cn(inputClass(), 'ps-9')}
              />
            </div>
            <select value={filters.language} onChange={(e) => setFilters({ ...filters, language: e.target.value as Language | '' })} className={cn(inputClass(), 'w-44')} aria-label={t('Langue')}>
              <option value="">{t('Toutes les langues')}</option>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {t(LANGUAGE_LABELS[l])}
                </option>
              ))}
            </select>
            <select value={filters.source} onChange={(e) => setFilters({ ...filters, source: e.target.value as ProverbSource | '' })} className={cn(inputClass(), 'w-52')} aria-label={t('Provenance')}>
              <option value="">{t('Toutes les provenances')}</option>
              {PROVERB_SOURCES.map((s) => (
                <option key={s} value={s}>
                  {t(PROVERB_SOURCE_LABELS[s])}
                </option>
              ))}
            </select>
            <select value={filters.active} onChange={(e) => setFilters({ ...filters, active: e.target.value as '' | '1' | '0' })} className={cn(inputClass(), 'w-44')} aria-label={t('État')}>
              <option value="">{t('Actifs et désactivés')}</option>
              <option value="1">{t('Actifs')}</option>
              <option value="0">{t('Désactivés')}</option>
            </select>
            {filters.source && (
              <Button variant="ghost" className="text-red-600 hover:bg-red-50" disabled={busy !== null} onClick={() => void removeSource(filters.source as ProverbSource)}>
                <Trash2 className="size-4" /> {t('Tout supprimer')}
              </Button>
            )}
          </div>

          {data === null ? (
            <Spinner />
          ) : data.items.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {filters.q || filters.language || filters.source || filters.active
                ? t('Aucun proverbe ne correspond à la recherche.')
                : t('Aucun proverbe pour le moment : ajoutez la bibliothèque, importez un fichier Excel ou saisissez-en un.')}
            </p>
          ) : (
            <>
              <BulkBar selection={selection} onApply={setEnabled} busy={busy === 'bulk'} />
              <ul className="divide-y divide-slate-100">
                {data.items.map((p) => (
                  <li key={p.id} className={cn('flex flex-wrap items-start gap-3 py-3', !p.active && 'opacity-50', selection.has(p.id) && 'bg-brand/5')}>
                    <SelectBox checked={selection.has(p.id)} onChange={() => selection.toggle(p.id)} label={t('Sélectionner ce proverbe')} />
                    <div className="min-w-0 flex-1">
                      <p dir="auto" lang={p.language} className="font-medium text-slate-800">
                        {p.text}
                      </p>
                      <p dir="auto" className="mt-0.5 text-sm text-slate-500">
                        {p.author ? `— ${p.author}` : t('Auteur non précisé')}
                      </p>
                    </div>
                    <Badge className="bg-slate-100 text-slate-600 uppercase">{p.language}</Badge>
                    <Badge className="bg-slate-100 text-slate-500">{t(PROVERB_SOURCE_LABELS[p.source])}</Badge>
                    {!p.active && <Badge className="bg-amber-100 text-amber-800">{t('Désactivé')}</Badge>}
                    <div className="flex">
                      <Button variant="ghost" className="px-2.5" title={p.active ? t('Désactiver') : t('Activer')} disabled={busy !== null} onClick={() => void toggle(p)}>
                        <Power className={cn('size-4', p.active ? 'text-emerald-600' : 'text-slate-400')} />
                      </Button>
                      <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={() => setEditing(p)}>
                        <Pencil className="size-4" />
                      </Button>
                      <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} disabled={busy !== null} onClick={() => void remove(p)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              {data.total > data.items.length && (
                <p className="text-center text-xs text-slate-400">{t('{shown} affichés sur {total} : affinez la recherche pour voir les autres.', { shown: data.items.length, total: data.total })}</p>
              )}
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

function ProverbForm({ initial, onCancel, onSaved }: { initial: ProverbDto | null; onCancel: () => void; onSaved: (message: string) => void }) {
  const { t, lang } = useT();
  const [d, setD] = useState<ProverbInput>(() => (initial ? { text: initial.text, author: initial.author, language: initial.language, active: initial.active } : { text: '', author: '', language: lang, active: true }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = proverbSchema.safeParse(d);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    setErrors({});
    setError(null);
    try {
      await api(initial ? `/inspiration/proverbs/${initial.id}` : '/inspiration/proverbs', { method: initial ? 'PUT' : 'POST', body: parsed.data });
      onSaved(initial ? t('Proverbe modifié.') : t('Proverbe ajouté.'));
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  // Diapositive telle qu'elle s'affichera (aperçu réduit et aperçu plein écran).
  const proverbSlide = (
    <ProverbSlide proverb={{ id: 'preview', text: d.text || '…', author: d.author ?? '', language: d.language, online: initial?.source === 'ONLINE' }} />
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-2">
      <div className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label={t('Proverbe')} required error={errors.text}>
          <textarea dir="auto" rows={3} value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} className={inputClass(!!errors.text)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <Field label={t('Qui l’a dit')} error={errors.author} hint={t('Ex. : Voltaire, Proverbe arabe…')}>
            <input dir="auto" value={d.author} onChange={(e) => setD({ ...d, author: e.target.value })} className={inputClass(!!errors.author)} />
          </Field>
          <Field label={t('Langue')}>
            <select value={d.language} onChange={(e) => setD({ ...d, language: e.target.value as Language })} className={inputClass()}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {t(LANGUAGE_LABELS[l])}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="flex gap-2">
          <Button type="submit" loading={saving}>
            {initial ? t('Enregistrer') : t('Ajouter')}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel}>
            {t('Annuler')}
          </Button>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">{t('Aperçu à l’écran')}</p>
        <ScaledSlide>{proverbSlide}</ScaledSlide>
        <FullScreenPreviewButton className="mt-3">{proverbSlide}</FullScreenPreviewButton>
      </div>
    </form>
  );
}
