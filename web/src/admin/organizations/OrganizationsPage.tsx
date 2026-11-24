/**
 * Entités (Baladna El Djazair, Baladna Qatar…) — réservé à qui gère toutes les entités.
 * Une entité regroupe ses zones, écrans, contenus, plannings, compteur sécurité et historique.
 */
import { useState, type FormEvent } from 'react';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { COUNTRY_CODES, COUNTRY_LABELS, fieldErrors, isCountryCode, organizationSchema, type CountryCode, type OrganizationDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Badge, Button, Card, Field, inputClass } from '../ui';

const TIMEZONES = ['Africa/Algiers', 'Asia/Qatar', 'Europe/Paris', 'Asia/Dubai', 'Asia/Riyadh', 'Africa/Casablanca', 'Africa/Tunis', 'UTC'];

interface Draft {
  code: string;
  name: string;
  country: CountryCode | null;
  timezone: string;
  active: boolean;
}

function OrgForm({ initial, onSubmit, onCancel }: { initial: Draft; onSubmit: (d: Draft) => Promise<void>; onCancel: () => void }) {
  const { t } = useT();
  const [d, setD] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = organizationSchema.safeParse(d);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(d);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 md:grid-cols-[120px_1fr_1fr_1fr]">
        <Field label={t('Code')} required error={errors.code} hint="DZ, QA…">
          <input dir="ltr" value={d.code} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase() })} className={cn(inputClass(!!errors.code), 'font-mono uppercase')} />
        </Field>
        <Field label={t('Nom')} required error={errors.name}>
          <input value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Baladna …" className={inputClass(!!errors.name)} />
        </Field>
        <Field label={t('Pays')} error={errors.country} hint={t('Sert aux suggestions de dates importantes')}>
          <select
            value={d.country ?? ''}
            onChange={(e) => setD({ ...d, country: isCountryCode(e.target.value) ? e.target.value : null })}
            className={inputClass(!!errors.country)}
          >
            <option value="">{t('Non précisé (journées internationales seulement)')}</option>
            {COUNTRY_CODES.map((c) => (
              <option key={c} value={c}>
                {t(COUNTRY_LABELS[c])}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('Fuseau horaire')} hint={t('Information : les écrans utilisent l’heure du mini PC')}>
          <select dir="ltr" value={d.timezone} onChange={(e) => setD({ ...d, timezone: e.target.value })} className={inputClass()}>
            {[...new Set([d.timezone, ...TIMEZONES])].map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} className="size-4 accent-brand" />
        {t('Entité active')}
      </label>
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {t('Enregistrer')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('Annuler')}
        </Button>
      </div>
    </form>
  );
}

export function OrganizationsPage() {
  const { t } = useT();
  const { orgs, reload } = useOrg();
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const toDraft = (o?: OrganizationDto): Draft => ({ code: o?.code ?? '', name: o?.name ?? '', country: o?.country ?? null, timezone: o?.timezone ?? 'Africa/Algiers', active: o?.active ?? true });

  async function remove(o: OrganizationDto) {
    if (!window.confirm(t('Supprimer l’entité « {name} » ?', { name: o.name }))) return;
    try {
      await api(`/organizations/${o.id}`, { method: 'DELETE' });
      setMessage({ kind: 'success', text: t('Entité « {name} » supprimée.', { name: o.name }) });
      await reload();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Suppression impossible' });
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Building2 className="size-6" /> {t('Entités')}
          </h1>
          <p className="text-sm text-slate-500">{t('Chaque entité a ses propres zones, écrans, contenus, compteur sécurité et historique.')}</p>
        </div>
        {editing !== 'new' && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> {t('Nouvelle entité')}
          </Button>
        )}
      </div>
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}
      {editing === 'new' && (
        <Card title={t('Nouvelle entité')}>
          <OrgForm
            initial={toDraft()}
            onCancel={() => setEditing(null)}
            onSubmit={async (d) => {
              await api('/organizations', { method: 'POST', body: d });
              setEditing(null);
              setMessage({ kind: 'success', text: t('Entité créée. Choisissez-la en haut de l’écran pour y créer ses zones.') });
              await reload();
            }}
          />
        </Card>
      )}
      <Card>
        <ul className="divide-y divide-slate-100">
          {orgs.map((o) =>
            editing === o.id ? (
              <li key={o.id} className="py-4">
                <OrgForm
                  initial={toDraft(o)}
                  onCancel={() => setEditing(null)}
                  onSubmit={async (d) => {
                    await api(`/organizations/${o.id}`, { method: 'PUT', body: d });
                    setEditing(null);
                    await reload();
                  }}
                />
              </li>
            ) : (
              <li key={o.id} className={cn('flex flex-wrap items-center gap-4 py-3', !o.active && 'opacity-60')}>
                <span className="rounded bg-slate-800 px-2 py-1 font-mono text-xs font-bold text-white">{o.code}</span>
                <div className="min-w-48 flex-1">
                  <div className="font-semibold text-slate-800">
                    {o.name} {!o.active && <Badge className="ms-2 bg-slate-200 text-slate-600">{t('inactive')}</Badge>}
                  </div>
                  <div className="text-xs text-slate-500">
                    {[o.country ? t(COUNTRY_LABELS[o.country]) : null, o.timezone].filter(Boolean).join(' · ')} · {t('{n} zone(s)', { n: o.zoneCount })} · {t('{n} écran(s)', { n: o.screenCount })}
                  </div>
                </div>
                <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={() => setEditing(o.id)}>
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} onClick={() => void remove(o)}>
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ),
          )}
        </ul>
      </Card>
    </div>
  );
}
