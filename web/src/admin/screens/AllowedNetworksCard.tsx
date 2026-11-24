/**
 * Adresses IP autorisées : seuls les appareils dont l'adresse figure ici peuvent
 * afficher un code d'appairage (et donc être ajoutés comme écran).
 *  - En local : 127.0.0.1 et ::1 (ce PC).
 *  - Dans le cloud : ajoutez les adresses IP publiques de l'usine et des bureaux.
 * Les appareils refusés récemment apparaissent avec un bouton « Autoriser ».
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, ShieldCheck, ShieldX, Trash2 } from 'lucide-react';
import { allowedNetworkSchema, fieldErrors, type AllowedNetworksDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { useT } from '../i18n';
import { Alert, Badge, Button, Card, Field, inputClass, Spinner } from '../ui';

export function AllowedNetworksCard() {
  const { t, fmtDate } = useT();
  const [data, setData] = useState<AllowedNetworksDto | null>(null);
  const [draft, setDraft] = useState({ value: '', label: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    api<AllowedNetworksDto>('/screen-networks')
      .then(setData)
      .catch((e) => setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Chargement impossible') }));
  }, [t]);
  useEffect(() => {
    load();
    const timer = setInterval(load, 30_000); // nouvelles tentatives refusées
    return () => clearInterval(timer);
  }, [load]);

  async function add(value: string, label: string) {
    const parsed = allowedNetworkSchema.safeParse({ value, label });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    setErrors({});
    setMessage(null);
    try {
      setData(await api<AllowedNetworksDto>('/screen-networks', { method: 'POST', body: parsed.data }));
      setDraft({ value: '', label: '' });
      setMessage({ kind: 'success', text: t('Adresse « {value} » autorisée.', { value: parsed.data.value }) });
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.fields);
        setMessage({ kind: 'error', text: e.message });
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string, value: string) {
    if (!confirm(t('Retirer l’adresse « {value} » ? Les nouveaux écrans de cette adresse ne pourront plus être ajoutés (les écrans déjà associés continuent de fonctionner).', { value }))) return;
    try {
      setData(await api<AllowedNetworksDto>(`/screen-networks/${id}`, { method: 'DELETE' }));
      setMessage({ kind: 'success', text: t('Adresse retirée.') });
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Suppression impossible') });
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void add(draft.value, draft.label);
  }

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <ShieldCheck className="size-4" /> {t('Adresses IP autorisées')}
        </span>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          {t('Seuls les appareils dont l’adresse IP figure ici peuvent afficher un code d’appairage et être ajoutés comme écran. Les écrans déjà associés ne sont pas concernés. Une fois l’application dans le cloud, ajoutez les adresses IP publiques de vos sites (adresse exacte ou plage, ex. 41.200.10.0/24).')}
        </p>
        {message && (
          <Alert kind={message.kind} onClose={() => setMessage(null)}>
            {message.text}
          </Alert>
        )}
        {data === null ? (
          <Spinner />
        ) : (
          <>
            {data.items.length === 0 && (
              <Alert kind="error">{t('Aucune adresse autorisée : aucun nouvel écran ne peut être ajouté.')}</Alert>
            )}
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.items.map((n) => (
                <li key={n.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                  <span dir="ltr" className="font-mono font-semibold text-slate-800">
                    {n.value}
                  </span>
                  <span className="flex-1 text-sm text-slate-500">{n.label}</span>
                  {n.value === data.yourIp && <Badge className="bg-sky-100 text-sky-800">{t('Votre adresse actuelle')}</Badge>}
                  <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Retirer')} onClick={() => void remove(n.id, n.value)}>
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>

            <form onSubmit={submit} noValidate className="grid gap-3 md:grid-cols-[220px_1fr_auto] md:items-end">
              <Field label={t('Adresse IP ou plage')} error={errors.value}>
                <input
                  dir="ltr"
                  value={draft.value}
                  onChange={(e) => setDraft({ ...draft, value: e.target.value })}
                  placeholder="41.200.10.25"
                  className={inputClass(!!errors.value) + ' font-mono'}
                />
              </Field>
              <Field label={t('Description (facultatif)')} error={errors.label}>
                <input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder={t('Ex. : usine de Blida')} className={inputClass(!!errors.label)} />
              </Field>
              <Button type="submit" loading={saving}>
                <Plus className="size-4" /> {t('Autoriser')}
              </Button>
            </form>

            {data.refused.length > 0 && (
              <div className="space-y-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <ShieldX className="size-4 text-red-600" /> {t('Appareils refusés récemment')}
                </h3>
                <ul className="divide-y divide-slate-100 rounded-xl border border-red-100 bg-red-50/40">
                  {data.refused.map((r) => (
                    <li key={r.ip} className="flex flex-wrap items-center gap-3 px-4 py-2">
                      <span dir="ltr" className="font-mono font-semibold text-slate-800">
                        {r.ip}
                      </span>
                      <span className="flex-1 text-sm text-slate-500">
                        {t('{n} tentative(s), dernière le {date}', { n: r.count, date: fmtDate(r.at) })}
                      </span>
                      <Button variant="secondary" disabled={saving} onClick={() => void add(r.ip, t('Autorisé depuis les tentatives refusées'))}>
                        <Plus className="size-4" /> {t('Autoriser')}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
