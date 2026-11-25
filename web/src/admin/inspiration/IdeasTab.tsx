/**
 * Onglet « Idées du jour » :
 *  - QR code : ouvre un e-mail vers l'adresse des idées (idea@baladna-algeria.com
 *    par défaut). Généré automatiquement, téléchargeable en PNG pour une affiche,
 *    ou remplacé par une image de QR code envoyée par les RH ;
 *  - idées retenues : les RH saisissent les bonnes idées reçues par e-mail ;
 *    elles s'affichent sur les écrans avec le QR code.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Download, Lightbulb, Mail, Pencil, Plus, Power, RotateCcw, Save, Trash2 } from 'lucide-react';
import {
  dailyIdeaSchema,
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  type DailyIdeaDto,
  type InspirationSettingsDto,
  type Language,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { ideaMailto, qrPngDataUrl, useQrSvg } from '../../lib/qr';
import { cn } from '../../slides/parts';
import { IdeaSlide } from '../../slides/special';
import { toDateTimeInput } from '../announcements/formState';
import { usePlaces } from '../realtime';
import { describePlaces, placesToTarget, TargetField, targetToPlaces, type TargetValue } from '../ZoneTargetField';
import { useT } from '../i18n';
import { ImageUpload } from '../ImageUpload';
import { ScaledSlide } from '../SlidePreview';
import { FullScreenPreviewButton } from '../FullScreenPreview';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { Alert, Badge, Button, Card, Field, inputClass, Spinner } from '../ui';
import type { SaveSettings } from './InspirationPage';

type Message = { kind: 'success' | 'error'; text: string } | null;

export function IdeasTab({ settings, save }: { settings: InspirationSettingsDto; save: SaveSettings }) {
  const { t, fmtDate } = useT();
  const { places } = usePlaces();
  const [ideas, setIdeas] = useState<DailyIdeaDto[] | null>(null);
  const [editing, setEditing] = useState<DailyIdeaDto | 'new' | null>(null);
  const [message, setMessage] = useState<Message>(null);

  const load = useCallback(() => {
    api<DailyIdeaDto[]>('/inspiration/ideas')
      .then(setIdeas)
      .catch((e) => setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Chargement impossible') }));
  }, [t]);
  useEffect(load, [load]);

  // Sélection multiple (seulement les idées de son périmètre) : activer / désactiver en une fois.
  const selection = useSelection(ideas?.filter((i) => i.canEdit).map((i) => i.id) ?? []);
  const [bulkBusy, setBulkBusy] = useState(false);
  async function setEnabled(ids: string[], enabled: boolean) {
    setBulkBusy(true);
    setMessage(null);
    try {
      setMessage({ kind: 'success', text: await applyEnabled('/inspiration/ideas/bulk-enabled', ids, enabled, t) });
      selection.clear();
      load();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Opération impossible') });
    } finally {
      setBulkBusy(false);
    }
  }
  const toggle = (i: DailyIdeaDto) => setEnabled([i.id], !i.active);
  async function remove(i: DailyIdeaDto) {
    if (!confirm(t('Supprimer cette idée ?'))) return;
    await api(`/inspiration/ideas/${i.id}`, { method: 'DELETE' }).catch(() => undefined);
    setMessage({ kind: 'success', text: t('Idée supprimée.') });
    load();
  }

  const now = Date.now();
  const onScreen = (i: DailyIdeaDto) => i.active && (!i.startAt || Date.parse(i.startAt) <= now) && (!i.endAt || Date.parse(i.endAt) >= now);

  return (
    <div className="space-y-6">
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}
      {settings.canManageAll && <QrCard settings={settings} save={save} onMessage={setMessage} />}

      <Card
        title={t('Idées retenues')}
        actions={
          editing === null && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" /> {t('Ajouter une idée')}
            </Button>
          )
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            {t('Les employés envoient leurs idées par e-mail (QR code). Saisissez ici celles qui sont retenues : elles s’affichent sur les écrans.')}
          </p>
          {editing !== null && (
            <IdeaForm
              initial={editing === 'new' ? null : editing}
              settings={settings}
              onCancel={() => setEditing(null)}
              onSaved={(text) => {
                setEditing(null);
                setMessage({ kind: 'success', text });
                load();
              }}
            />
          )}
          {ideas === null ? (
            <Spinner />
          ) : ideas.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">{t('Aucune idée retenue pour le moment.')}</p>
          ) : (
            <>
            <BulkBar selection={selection} onApply={setEnabled} busy={bulkBusy} />
            <ul className="divide-y divide-slate-100">
              {ideas.map((i) => (
                <li key={i.id} className={cn('flex flex-wrap items-start gap-3 py-3', !i.active && 'opacity-50', selection.has(i.id) && 'bg-brand/5')}>
                  <SelectBox checked={selection.has(i.id)} onChange={() => selection.toggle(i.id)} disabled={!i.canEdit} label={t('Sélectionner cette idée')} />
                  <Lightbulb className="mt-0.5 size-5 shrink-0 text-gold-dark" />
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="font-medium text-slate-800">
                      {i.text}
                    </p>
                    <p className="mt-0.5 text-sm text-slate-500">
                      {[i.employeeName, i.department].filter(Boolean).join(' · ') || t('Auteur non précisé')}
                      {' · '}
                      {i.places.areaIds.length + i.places.zoneIds.length + i.places.locationIds.length
                        ? describePlaces(places, i.places).join(', ')
                        : t('Toute l’entité')}
                      {(i.startAt || i.endAt) && (
                        <span>
                          {' · '}
                          {i.startAt ? fmtDate(i.startAt, { day: 'numeric', month: 'short' }) : '…'} → {i.endAt ? fmtDate(i.endAt, { day: 'numeric', month: 'short' }) : '…'}
                        </span>
                      )}
                    </p>
                  </div>
                  {!i.active ? (
                    <Badge className="bg-amber-100 text-amber-800">{t('Affichage désactivé')}</Badge>
                  ) : onScreen(i) ? (
                    <Badge className="bg-emerald-600 text-white">{t('À l’écran')}</Badge>
                  ) : (
                    <Badge className="bg-slate-100 text-slate-500">{t('Pas à l’écran')}</Badge>
                  )}
                  <div className={cn('flex', !i.canEdit && 'hidden')}>
                    <Button variant="ghost" className="px-2.5" title={i.active ? t('Désactiver') : t('Activer')} onClick={() => void toggle(i)}>
                      <Power className={cn('size-4', i.active ? 'text-emerald-600' : 'text-slate-400')} />
                    </Button>
                    <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={() => setEditing(i)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} onClick={() => void remove(i)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------
// QR code des idées
// ---------------------------------------------------------------------
function QrCard({ settings, save, onMessage }: { settings: InspirationSettingsDto; save: SaveSettings; onMessage: (m: Message) => void }) {
  const { t } = useT();
  const [email, setEmail] = useState(settings.ideaEmail);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  useEffect(() => setEmail(settings.ideaEmail), [settings.ideaEmail]);
  const generated = useQrSvg(settings.qrImageUrl ? null : ideaMailto(settings.ideaEmail));

  async function apply(patch: Parameters<SaveSettings>[0], text: string) {
    setSaving(true);
    setError(null);
    try {
      await save(patch);
      onMessage({ kind: 'success', text });
    } catch (e) {
      if (e instanceof ApiError) setError(e.fields.ideaEmail ?? e.message);
    } finally {
      setSaving(false);
    }
  }

  async function downloadPng() {
    const link = document.createElement('a');
    link.href = await qrPngDataUrl(ideaMailto(settings.ideaEmail));
    link.download = `qr-idees-${settings.ideaEmail.split('@')[0]}.png`;
    link.click();
  }

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <Mail className="size-4" /> {t('QR code « Proposez votre idée »')}
        </span>
      }
    >
      <div className="grid gap-6 md:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center gap-2">
          <div className="size-52 rounded-xl border-4 border-gold bg-white p-2">
            {settings.qrImageUrl ? (
              <img src={settings.qrImageUrl} alt={t('QR code personnalisé')} className="size-full object-contain" />
            ) : generated ? (
              <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: generated }} />
            ) : null}
          </div>
          <Badge className={settings.qrImageUrl ? 'bg-gold-light text-brand-darker' : 'bg-slate-100 text-slate-600'}>
            {settings.qrImageUrl ? t('QR code personnalisé') : t('Généré automatiquement')}
          </Badge>
        </div>

        <div className="space-y-4">
          {error && <Alert kind="error">{t(error)}</Alert>}
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void apply({ ideaEmail: email.trim() }, t('Adresse des idées enregistrée.'));
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <Field label={t('Adresse e-mail des idées')} className="min-w-72 flex-1" hint={t('Le QR code ouvre un e-mail vers cette adresse sur le téléphone de l’employé.')}>
              <input dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass()} />
            </Field>
            <Button type="submit" loading={saving} disabled={email.trim() === settings.ideaEmail}>
              <Save className="size-4" /> {t('Enregistrer')}
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {!settings.qrImageUrl && (
              <Button variant="secondary" onClick={() => void downloadPng()}>
                <Download className="size-4" /> {t('Télécharger le QR code (PNG)')}
              </Button>
            )}
            {settings.qrImageUrl ? (
              <Button variant="secondary" loading={saving} onClick={() => void apply({ qrImageId: null }, t('Retour au QR code généré automatiquement.'))}>
                <RotateCcw className="size-4" /> {t('Revenir au QR code automatique')}
              </Button>
            ) : (
              !customizing && (
                <Button variant="ghost" onClick={() => setCustomizing(true)}>
                  {t('Utiliser mon propre QR code…')}
                </Button>
              )
            )}
          </div>
          {customizing && !settings.qrImageUrl && (
            <div className="rounded-xl border border-dashed border-slate-300 p-4">
              <p className="mb-3 text-sm text-slate-600">{t('Envoyez l’image de votre QR code (PNG ou JPEG, carrée de préférence). Elle remplacera le QR code automatique sur les écrans.')}</p>
              <ImageUpload
                value={null}
                variant="image"
                label={t('Image du QR code')}
                onChange={(id) => {
                  if (!id) return;
                  setCustomizing(false);
                  void apply({ qrImageId: id }, t('QR code personnalisé enregistré.'));
                }}
              />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Formulaire d'idée
// ---------------------------------------------------------------------
interface IdeaDraft {
  /** Lieux d'affichage de l'idée */
  target: TargetValue;
  text: string;
  employeeName: string;
  department: string;
  language: Language;
  active: boolean;
  startAt: string;
  endAt: string;
}
const fromInput = (v: string) => (v ? new Date(v).toISOString() : null);

function IdeaForm({
  initial,
  settings,
  onCancel,
  onSaved,
}: {
  initial: DailyIdeaDto | null;
  settings: InspirationSettingsDto;
  onCancel: () => void;
  onSaved: (message: string) => void;
}) {
  const { t, lang } = useT();
  const [d, setD] = useState<IdeaDraft>(() =>
    initial
      ? { ...initial, target: placesToTarget(initial.places), startAt: toDateTimeInput(initial.startAt), endAt: toDateTimeInput(initial.endAt) }
      : { target: placesToTarget({ areaIds: [], zoneIds: [], locationIds: [] }), text: '', employeeName: '', department: '', language: lang, active: true, startAt: '', endAt: '' },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<IdeaDraft>) => setD((x) => ({ ...x, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { target, ...rest } = d;
    const body = { ...rest, places: targetToPlaces(target), startAt: fromInput(d.startAt), endAt: fromInput(d.endAt) };
    const parsed = dailyIdeaSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    setErrors({});
    setError(null);
    try {
      await api(initial ? `/inspiration/ideas/${initial.id}` : '/inspiration/ideas', { method: initial ? 'PUT' : 'POST', body: parsed.data });
      onSaved(initial ? t('Idée modifiée.') : t('Idée ajoutée : elle s’affiche sur les écrans.'));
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
  const ideaSlide = (
    <IdeaSlide
      idea={{ id: 'preview', text: d.text || '…', employeeName: d.employeeName, department: d.department, language: d.language }}
      email={settings.ideaEmail}
      qrImageUrl={settings.qrImageUrl}
    />
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:grid-cols-2">
      <div className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <Field label={t('Idée')} required error={errors.text}>
          <textarea dir="auto" rows={3} value={d.text} onChange={(e) => set({ text: e.target.value })} className={inputClass(!!errors.text)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Proposée par')} error={errors.employeeName}>
            <input dir="auto" value={d.employeeName} onChange={(e) => set({ employeeName: e.target.value })} placeholder={t('Nom de l’employé')} className={inputClass(!!errors.employeeName)} />
          </Field>
          <Field label={t('Service')} error={errors.department}>
            <input dir="auto" value={d.department} onChange={(e) => set({ department: e.target.value })} className={inputClass(!!errors.department)} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('Langue')}>
            <select value={d.language} onChange={(e) => set({ language: e.target.value as Language })} className={inputClass()}>
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>
                  {t(LANGUAGE_LABELS[l])}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Affichée à partir du')} hint={t('Facultatif')}>
            <input type="datetime-local" value={d.startAt} onChange={(e) => set({ startAt: e.target.value })} className={inputClass()} />
          </Field>
          <Field label={t('Jusqu’au')} error={errors.endAt} hint={t('Facultatif')}>
            <input type="datetime-local" value={d.endAt} onChange={(e) => set({ endAt: e.target.value })} className={inputClass(!!errors.endAt)} />
          </Field>
        </div>
        <TargetField value={d.target} onChange={(target) => set({ target })} perms={['inspiration.manage']} allowGroup={false} legend={t('Écrans qui affichent cette idée')} errors={errors} />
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
        <ScaledSlide>{ideaSlide}</ScaledSlide>
        <FullScreenPreviewButton className="mt-3">{ideaSlide}</FullScreenPreviewButton>
      </div>
    </form>
  );
}
