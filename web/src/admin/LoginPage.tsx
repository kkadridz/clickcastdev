/**
 * Page de connexion du back-office.
 */
import { useState, type FormEvent } from 'react';
import { LogIn } from 'lucide-react';
import { fieldErrors, loginSchema } from '@baladna/shared';
import { ApiError } from '../lib/api';
import { useAuth } from './auth';
import { LanguageSwitcher, useT } from './i18n';
import { Alert, Button, Field, inputClass } from './ui';

export function LoginPage() {
  const { login } = useAuth();
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await login(parsed.data);
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Connexion impossible');
      setPassword('');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand to-brand-dark px-4">
      <form onSubmit={onSubmit} noValidate className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl">
        <LanguageSwitcher className="mb-6 flex justify-center gap-1" />
        <img src="/logo-baladna.svg" alt="Baladna" className="mx-auto h-14" />
        <h1 className="mt-6 text-center text-xl font-bold text-slate-800">{t('Back-office RH')}</h1>
        <p className="mt-1 text-center text-sm text-slate-500">{t('Affichage dynamique de l’usine')}</p>

        <div className="mt-8 space-y-4">
          {message && <Alert kind="error">{message}</Alert>}
          <Field label={t('Adresse e-mail')} error={errors.email}>
            <input type="email" dir="ltr" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass(!!errors.email)} />
          </Field>
          <Field label={t('Mot de passe')} error={errors.password}>
            <input type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass(!!errors.password)} />
          </Field>
          <Button type="submit" loading={loading} className="w-full py-2.5">
            <LogIn className="size-4 rtl:rotate-180" /> {t('Se connecter')}
          </Button>
        </div>
      </form>
    </div>
  );
}
