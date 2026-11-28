/**
 * Employé du mois (par entité).
 *  - Les managers proposent un employé : motif + explication (« pourquoi »).
 *  - La Direction et les RH voient toutes les propositions du mois et désignent
 *    le ou les lauréats, avec une période d'affichage sur les écrans.
 *  - Un manager ne voit que ses propres propositions et leur état.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, ChevronLeft, ChevronRight, MapPin, Pencil, Plus, Power, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import {
  buildPlacesIndex,
  fieldErrors,
  isEmptyPlaces,
  NOMINATION_REASON_LABELS,
  NOMINATION_REASONS,
  NOMINATION_STATUS_LABELS,
  nominationSchema,
  type NominationDto,
  type NominationInput,
  type NominationReason,
  type PlaceSet,
} from '@baladna/shared';
import { mediaUrl, api, ApiError } from '../../lib/api';
import { Avatar, cn } from '../../slides/parts';
import { EmployeeOfMonthSlide } from '../../slides/special';
import { toDateTimeInput } from '../announcements/formState';
import { useT } from '../i18n';
import { ImageUpload } from '../ImageUpload';
import { refreshMenuBadges } from '../Layout';
import { useOrg } from '../org';
import { useAccess } from '../auth';
import { PlacePicker } from '../PlacePicker';
import { usePlaces } from '../realtime';
import { describePlaces, placesToTarget, TargetField, targetToPlaces } from '../ZoneTargetField';
import { ScaledSlide } from '../SlidePreview';
import { FullScreenPreviewButton } from '../FullScreenPreview';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { Alert, Badge, Button, Card, Field, inputClass, Spinner } from '../ui';

type Message = { kind: 'success' | 'error'; text: string } | null;

const pad = (n: number) => String(n).padStart(2, '0');
const currentMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};
const shiftMonth = (month: string, delta: number) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const STATUS_STYLE = {
  PROPOSED: 'bg-amber-100 text-amber-800',
  SELECTED: 'bg-emerald-600 text-white',
  NOT_SELECTED: 'bg-slate-100 text-slate-500',
} as const;

export function NominationsPage() {
  const { t, fmtDate } = useT();
  const { org, can } = useOrg();
  const canPropose = can('employeeOfMonth.propose');
  const canDecide = can('employeeOfMonth.decide');
  const [month, setMonth] = useState(currentMonth);
  const [items, setItems] = useState<NominationDto[] | null>(null);
  const [editing, setEditing] = useState<NominationDto | 'new' | null>(null);
  const [message, setMessage] = useState<Message>(null);

  const load = useCallback(() => {
    api<NominationDto[]>(`/nominations?month=${month}`)
      .then((list) => {
        setItems(list);
        refreshMenuBadges();
      })
      .catch((e) => setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Chargement impossible') }));
  }, [month, t]);
  useEffect(load, [load, org.id]);

  const monthLabel = (m: string) => {
    const label = fmtDate(new Date(`${m}-15T12:00:00`), { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  const winners = items?.filter((n) => n.status === 'SELECTED') ?? [];
  const others = items?.filter((n) => n.status !== 'SELECTED') ?? [];

  // Lauréats : activer / désactiver leur affichage (un ou plusieurs) sans annuler la décision.
  const selection = useSelection(winners.filter((n) => n.can.decide).map((n) => n.id));
  const [bulkBusy, setBulkBusy] = useState(false);
  async function setEnabled(ids: string[], enabled: boolean) {
    setBulkBusy(true);
    setMessage(null);
    try {
      setMessage({ kind: 'success', text: await applyEnabled('/nominations/bulk-enabled', ids, enabled, t) });
      selection.clear();
      load();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Opération impossible') });
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-bold">
            <Trophy className="size-7 text-gold-dark" /> {t('Employé du mois')}
          </h1>
          <p className="mt-1 text-slate-500">
            {canDecide
              ? t('Les managers proposent des employés ; la Direction et les RH désignent le ou les lauréats, affichés sur les écrans.')
              : t('Proposez un employé qui s’est distingué ce mois-ci : la Direction et les RH choisiront le lauréat.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" className="px-2.5" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label={t('Mois précédent')}>
            <ChevronLeft className="size-4 rtl:rotate-180" />
          </Button>
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className={cn(inputClass(), 'w-44')} aria-label={t('Mois')} />
          <Button variant="secondary" className="px-2.5" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label={t('Mois suivant')}>
            <ChevronRight className="size-4 rtl:rotate-180" />
          </Button>
        </div>
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {canPropose && editing === null && (
        <Button onClick={() => setEditing('new')}>
          <Plus className="size-4" /> {t('Proposer un employé pour {month}', { month: monthLabel(month) })}
        </Button>
      )}
      {editing !== null && (
        <NominationForm
          month={month}
          initial={editing === 'new' ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMessage({ kind: 'success', text });
            load();
          }}
        />
      )}

      {items === null ? (
        <Spinner />
      ) : (
        <>
          <Card
            title={
              <span className="flex items-center gap-2">
                <Trophy className="size-4 text-gold-dark" /> {t('Lauréat(s) de {month}', { month: monthLabel(month) })}
              </span>
            }
          >
            {winners.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">{t('Aucun lauréat désigné pour ce mois.')}</p>
            ) : (
              <div className="space-y-4">
                <BulkBar selection={selection} onApply={setEnabled} busy={bulkBusy} />
                {winners.map((n) => (
                  <NominationCard
                    key={n.id}
                    n={n}
                    onEdit={() => setEditing(n)}
                    onChanged={load}
                    onMessage={setMessage}
                    display={
                      n.can.decide
                        ? { selected: selection.has(n.id), onSelect: () => selection.toggle(n.id), onToggle: () => void setEnabled([n.id], !n.displayEnabled), busy: bulkBusy }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
          </Card>

          <Card title={canDecide ? t('Propositions ({n})', { n: others.length }) : t('Mes propositions ({n})', { n: items.length })}>
            {(canDecide ? others : items).length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">{t('Aucune proposition pour ce mois.')}</p>
            ) : (
              <div className="space-y-4">
                {(canDecide ? others : items).map((n) => (
                  <NominationCard key={n.id} n={n} onEdit={() => setEditing(n)} onChanged={load} onMessage={setMessage} />
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Une proposition
// ---------------------------------------------------------------------
/** Période d'affichage proposée : d'aujourd'hui à la fin du mois suivant le mois récompensé. */
function defaultDisplay(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const now = new Date();
  now.setSeconds(0, 0);
  let until = new Date(y, m + 1, 0, 23, 59); // dernier jour du mois suivant
  if (until <= now) until = new Date(now.getTime() + 30 * 86_400_000);
  return { from: toDateTimeInput(now.toISOString()), until: toDateTimeInput(until.toISOString()) };
}

/** Lauréat : case de sélection et bouton marche / arrêt de l'affichage. */
interface DisplayControls {
  selected: boolean;
  onSelect: () => void;
  onToggle: () => void;
  busy: boolean;
}

function NominationCard({
  n,
  onEdit,
  onChanged,
  onMessage,
  display,
}: {
  n: NominationDto;
  onEdit: () => void;
  onChanged: () => void;
  onMessage: (m: Message) => void;
  display?: DisplayControls;
}) {
  const { t, fmtDate } = useT();
  const { places } = usePlaces();
  const [deciding, setDeciding] = useState<'SELECTED' | 'NOT_SELECTED' | null>(null);
  // Lieux d'affichage proposés : ceux déjà choisis, sinon le lieu de travail de l'employé.
  const [draft, setDraft] = useState(() => ({
    note: '',
    ...defaultDisplay(n.month),
    target: placesToTarget(isEmptyPlaces(n.displayPlaces) ? n.workplace : n.displayPlaces),
  }));
  const describe = (p: PlaceSet) => (isEmptyPlaces(p) ? t('Toute l’entité') : describePlaces(places, p).join(', '));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function decide(status: 'SELECTED' | 'NOT_SELECTED' | 'PROPOSED') {
    setBusy(true);
    setErrors({});
    try {
      await api(`/nominations/${n.id}/decision`, {
        method: 'POST',
        body: {
          status,
          note: draft.note,
          displayFrom: status === 'SELECTED' ? new Date(draft.from).toISOString() : null,
          displayUntil: status === 'SELECTED' ? new Date(draft.until).toISOString() : null,
          displayPlaces: status === 'SELECTED' ? targetToPlaces(draft.target) : { areaIds: [], zoneIds: [], locationIds: [] },
        },
      });
      setDeciding(null);
      onMessage({
        kind: 'success',
        text:
          status === 'SELECTED'
            ? t('{name} est désigné(e) employé(e) du mois : affichage sur les écrans pendant la période choisie.', { name: n.fullName })
            : status === 'NOT_SELECTED'
              ? t('Proposition non retenue.')
              : t('Proposition remise en attente.'),
      });
      onChanged();
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.fields);
        onMessage({ kind: 'error', text: e.message });
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(t('Supprimer la proposition de {name} ?', { name: n.fullName }))) return;
    try {
      await api(`/nominations/${n.id}`, { method: 'DELETE' });
      onMessage({ kind: 'success', text: t('Proposition supprimée.') });
      onChanged();
    } catch (e) {
      onMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Suppression impossible') });
    }
  }

  return (
    <div className={cn('rounded-xl border p-4', n.status === 'SELECTED' ? 'border-gold bg-gold-light/30' : 'border-slate-200', display?.selected && 'ring-2 ring-brand/40')}>
      <div className={cn('flex flex-wrap items-start gap-4', n.status === 'SELECTED' && !n.displayEnabled && 'opacity-60')}>
        {display && <SelectBox checked={display.selected} onChange={display.onSelect} label={t('Sélectionner {name}', { name: n.fullName })} />}
        <Avatar
          person={{ id: n.id, fullName: n.fullName, photoUrl: n.photoUrl, jobTitle: null, newJobTitle: null, department: null, arrivalDate: null, message: null }}
          size={64}
          color="#c9924f"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span dir="auto" className="text-lg font-bold text-slate-900">
              {n.fullName}
            </span>
            <Badge className={STATUS_STYLE[n.status]}>{t(NOMINATION_STATUS_LABELS[n.status])}</Badge>
            <Badge className="bg-brand/10 text-brand">{t(NOMINATION_REASON_LABELS[n.reason])}</Badge>
            {n.status === 'SELECTED' && !n.displayEnabled && <Badge className="bg-amber-100 text-amber-800">{t('Affichage désactivé')}</Badge>}
          </div>
          {(n.jobTitle || n.department) && <p className="text-sm text-slate-600">{[n.jobTitle, n.department].filter(Boolean).join(' · ')}</p>}
          {!isEmptyPlaces(n.workplace) && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
              <MapPin className="size-3.5" /> {describe(n.workplace)}
            </p>
          )}
          <p dir="auto" className="mt-2 whitespace-pre-line text-slate-700">
            {n.details}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            {t('Proposé par {name} le {date}', { name: n.proposedBy.name, date: fmtDate(n.createdAt, { day: 'numeric', month: 'long' }) })}
            {n.decidedBy && n.decidedAt && ` · ${t('Décision de {name} le {date}', { name: n.decidedBy.name, date: fmtDate(n.decidedAt, { day: 'numeric', month: 'long' }) })}`}
          </p>
          {n.status === 'SELECTED' && n.displayFrom && n.displayUntil && (
            <p className="mt-1 text-sm font-medium text-emerald-700">
              {t('Affiché sur les écrans du {from} au {until}', { from: fmtDate(n.displayFrom, { day: 'numeric', month: 'long' }), until: fmtDate(n.displayUntil, { day: 'numeric', month: 'long' }) })}
              {' · '}
              {describe(n.displayPlaces)}
            </p>
          )}
          {n.decisionNote && (
            <p dir="auto" className="mt-1 text-sm text-slate-500 italic">
              {t('Note : {note}', { note: n.decisionNote })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {display && (
            <Button
              variant="ghost"
              className="px-2.5"
              disabled={display.busy}
              title={n.displayEnabled ? t('Désactiver l’affichage') : t('Activer l’affichage')}
              onClick={display.onToggle}
            >
              <Power className={cn('size-4', n.displayEnabled ? 'text-emerald-600' : 'text-slate-400')} />
            </Button>
          )}
          {n.can.edit && (
            <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={onEdit}>
              <Pencil className="size-4" />
            </Button>
          )}
          {n.can.delete && (
            <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} onClick={() => void remove()}>
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
      </div>

      {n.can.decide && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          {deciding === null ? (
            <div className="flex flex-wrap gap-2">
              {n.status !== 'SELECTED' && (
                <Button variant="success" onClick={() => setDeciding('SELECTED')}>
                  <Trophy className="size-4" /> {t('Désigner lauréat')}
                </Button>
              )}
              {n.status === 'PROPOSED' && (
                <Button variant="secondary" onClick={() => setDeciding('NOT_SELECTED')}>
                  <X className="size-4" /> {t('Ne pas retenir')}
                </Button>
              )}
              {n.status !== 'PROPOSED' && (
                <Button variant="ghost" loading={busy} onClick={() => void decide('PROPOSED')}>
                  <RotateCcw className="size-4" /> {t('Remettre en attente')}
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {deciding === 'SELECTED' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t('Affiché sur les écrans à partir du')} error={errors.displayFrom}>
                    <input type="datetime-local" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} className={inputClass()} />
                  </Field>
                  <Field label={t('Jusqu’au')} error={errors.displayUntil}>
                    <input type="datetime-local" value={draft.until} onChange={(e) => setDraft({ ...draft, until: e.target.value })} className={inputClass(!!errors.displayUntil)} />
                  </Field>
                  <div className="sm:col-span-2">
                    <TargetField
                      value={draft.target}
                      onChange={(target) => setDraft({ ...draft, target })}
                      perms={['employeeOfMonth.decide']}
                      allowGroup={false}
                      legend={t('Écrans qui affichent le lauréat')}
                      errors={errors}
                    />
                  </div>
                </div>
              )}
              <Field label={t('Note (facultatif)')} hint={t('Visible par le manager qui a proposé')}>
                <input dir="auto" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} className={inputClass()} />
              </Field>
              <div className="flex gap-2">
                <Button variant={deciding === 'SELECTED' ? 'success' : 'primary'} loading={busy} onClick={() => void decide(deciding)}>
                  <Check className="size-4" /> {deciding === 'SELECTED' ? t('Confirmer le lauréat') : t('Confirmer')}
                </Button>
                <Button variant="secondary" onClick={() => setDeciding(null)}>
                  {t('Annuler')}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------
// Formulaire de proposition
// ---------------------------------------------------------------------
function NominationForm({ month, initial, onCancel, onSaved }: { month: string; initial: NominationDto | null; onCancel: () => void; onSaved: (message: string) => void }) {
  const { t } = useT();
  const { org } = useOrg();
  const access = useAccess();
  const { places } = usePlaces();
  if (places) access.withPlaces(buildPlacesIndex(places.zones, places.locations));
  const perms = ['employeeOfMonth.propose', 'employeeOfMonth.decide'] as const;
  // Limité à certains lieux : le lieu de travail est obligatoire et choisi dans son périmètre.
  const limited = !perms.some((p) => access.canWholeOrg(p, org.id));
  const [d, setD] = useState<NominationInput>(() =>
    initial
      ? {
          month: initial.month,
          fullName: initial.fullName,
          jobTitle: initial.jobTitle,
          department: initial.department,
          photoId: initial.photoId,
          reason: initial.reason,
          details: initial.details,
          workplace: initial.workplace,
        }
      : { month, fullName: '', jobTitle: '', department: '', photoId: null, reason: '' as NominationReason, details: '', workplace: { areaIds: [], zoneIds: [], locationIds: [] } },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<NominationInput>) => setD((x) => ({ ...x, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = nominationSchema.safeParse(d);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    setErrors({});
    setError(null);
    try {
      await api(initial ? `/nominations/${initial.id}` : '/nominations', { method: initial ? 'PUT' : 'POST', body: parsed.data });
      onSaved(initial ? t('Proposition modifiée.') : t('Proposition envoyée : la Direction et les RH vont l’examiner.'));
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
  const eomSlide = (
    <EmployeeOfMonthSlide
      employee={{
        id: 'preview',
        month: d.month,
        fullName: d.fullName || '…',
        jobTitle: d.jobTitle ?? '',
        department: d.department ?? '',
        photoUrl: d.photoId ? mediaUrl(d.photoId) : null,
        reason: (d.reason || 'OTHER') as NominationReason,
        details: d.details,
      }}
    />
  );

  return (
    <Card title={initial ? t('Modifier la proposition') : t('Proposer un employé')}>
      <form onSubmit={submit} noValidate className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {error && <Alert kind="error">{error}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Nom et prénom')} required error={errors.fullName}>
              <input dir="auto" value={d.fullName} onChange={(e) => set({ fullName: e.target.value })} className={inputClass(!!errors.fullName)} />
            </Field>
            <Field label={t('Mois récompensé')} error={errors.month}>
              <input type="month" value={d.month} onChange={(e) => set({ month: e.target.value })} className={inputClass(!!errors.month)} />
            </Field>
            <Field label={t('Poste')} error={errors.jobTitle}>
              <input dir="auto" value={d.jobTitle} onChange={(e) => set({ jobTitle: e.target.value })} className={inputClass(!!errors.jobTitle)} />
            </Field>
            <Field label={t('Service')} error={errors.department}>
              <input dir="auto" value={d.department} onChange={(e) => set({ department: e.target.value })} className={inputClass(!!errors.department)} />
            </Field>
          </div>
          <Field label={t('Motif')} required error={errors.reason}>
            <select value={d.reason} onChange={(e) => set({ reason: e.target.value as NominationReason })} className={inputClass(!!errors.reason)}>
              <option value="">{t('— Choisir un motif —')}</option>
              {NOMINATION_REASONS.map((r) => (
                <option key={r} value={r}>
                  {t(NOMINATION_REASON_LABELS[r])}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('Pourquoi ?')} required error={errors.details} hint={t('Décrivez ce que l’employé a fait de remarquable (affiché sur les écrans s’il est désigné).')}>
            <textarea dir="auto" rows={4} value={d.details} onChange={(e) => set({ details: e.target.value })} className={inputClass(!!errors.details)} />
          </Field>
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">
              {t('Lieu de travail de l’employé')}
              {limited && <span className="text-red-500"> *</span>}
            </p>
            <p className="mb-2 text-xs text-slate-500">
              {limited ? t('Choisissez où travaille l’employé (dans votre périmètre).') : t('Facultatif : sert à proposer les écrans où afficher le lauréat.')}
            </p>
            {places ? (
              <PlacePicker
                places={places}
                value={{ areaIds: d.workplace?.areaIds ?? [], zoneIds: d.workplace?.zoneIds ?? [], locationIds: d.workplace?.locationIds ?? [] }}
                onChange={(workplace) => set({ workplace })}
                canUse={(kind, id) => perms.some((p) => access.coversPlace(p, org.id, kind, id))}
                showScreens={false}
                hideUnusable={limited}
              />
            ) : (
              <Spinner />
            )}
            {errors.workplace && <p className="mt-1 text-xs font-medium text-red-600">{t(errors.workplace)}</p>}
          </div>
          <ImageUpload value={d.photoId ?? null} variant="photo" label={t('Photo (facultatif)')} onChange={(id) => set({ photoId: id })} />
          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              {initial ? t('Enregistrer') : t('Envoyer la proposition')}
            </Button>
            <Button type="button" variant="secondary" onClick={onCancel}>
              {t('Annuler')}
            </Button>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">{t('Aperçu à l’écran (si désigné lauréat)')}</p>
          <ScaledSlide>{eomSlide}</ScaledSlide>
          <FullScreenPreviewButton className="mt-3">{eomSlide}</FullScreenPreviewButton>
        </div>
      </form>
    </Card>
  );
}
