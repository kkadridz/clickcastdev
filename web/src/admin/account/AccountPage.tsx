/**
 * Mon compte : informations et changement de mot de passe.
 */
import { useState, type FormEvent } from 'react';
import { KeyRound } from 'lucide-react';
import { fieldErrors, PASSWORD_MIN_LENGTH, passwordChangeSchema } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { useUser } from '../auth';
import { useOrg } from '../org';
import { RoleName } from '../roles/RoleName';
import { LanguageSwitcher, useT } from '../i18n';
import { Alert, Button, Card, Field, inputClass } from '../ui';

export function AccountPage() {
  const user = useUser();
  const { t } = useT();
  const { orgs } = useOrg();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const parsed = passwordChangeSchema.safeParse({ current: form.current, next: form.next });
    const errs = parsed.success ? {} : fieldErrors(parsed.error);
    if (form.next !== form.confirm) errs.confirm = 'Les deux mots de passe ne correspondent pas';
    setErrors(errs);
    if (!parsed.success || Object.keys(errs).length) return;
    setSaving(true);
    try {
      await api('/auth/password', { method: 'POST', body: parsed.data });
      setForm({ current: '', next: '', confirm: '' });
      setMessage({ kind: 'success', text: t('Mot de passe modifié.') });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setMessage({ kind: 'error', text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  const pwd = (key: keyof typeof form, label: string, autoComplete: string) => (
    <Field label={label} required error={errors[key]}>
      <input type="password" dir="ltr" autoComplete={autoComplete} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={inputClass(!!errors[key])} />
    </Field>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">{t('Mon compte')}</h1>
      <Card title={t('Informations')}>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-slate-500">{t('Nom')}</dt>
          <dd className="font-medium">{user.name}</dd>
          <dt className="text-slate-500">{t('Adresse e-mail')}</dt>
          <dd className="font-medium" dir="ltr">{user.email}</dd>
          <dt className="text-slate-500">{t('Rôles attribués')}</dt>
          <dd>
            <ul className="space-y-1">
              {user.grants.map((g, i) => (
                <li key={i}>
                  <RoleName role={{ key: g.roleKey, name: g.roleName }} /> ·{' '}
                  {g.organizationId ? (orgs.find((o) => o.id === g.organizationId)?.name ?? '?') : t('Toutes les entités')} ·{' '}
                  {g.allZones ? t('tous les lieux') : t('{n} lieu(x)', { n: g.areaIds.length + g.zoneIds.length + g.locationIds.length })}
                </li>
              ))}
              {user.grants.length === 0 && <li className="text-red-600">{t('Aucun rôle')}</li>}
            </ul>
          </dd>
          <dt className="text-slate-500">{t('Langue de l’interface')}</dt>
          <dd>
            <LanguageSwitcher className="flex gap-1" />
            <p className="mt-1 text-xs text-slate-500">{t('Enregistrée dans votre compte : vous la retrouvez sur tous les postes.')}</p>
          </dd>
        </dl>
      </Card>

      <Card title={t('Changer mon mot de passe')}>
        <form onSubmit={submit} noValidate className="space-y-4">
          {message && <Alert kind={message.kind}>{message.text}</Alert>}
          {pwd('current', t('Mot de passe actuel'), 'current-password')}
          {pwd('next', t('Nouveau mot de passe'), 'new-password')}
          {pwd('confirm', t('Confirmer le nouveau mot de passe'), 'new-password')}
          <p className="text-xs text-slate-500">{t('Au moins {n} caractères, dont une lettre et un chiffre.', { n: PASSWORD_MIN_LENGTH })}</p>
          <Button type="submit" loading={saving}>
            <KeyRound className="size-4" /> {t('Modifier le mot de passe')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
