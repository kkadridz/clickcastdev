/**
 * Page d'entrée de l'application (aussi affichée à l'adresse racine « / ») :
 *  - à gauche, le panneau de marque (logo, nom, slogan) ;
 *  - à droite, la connexion au back-office (comptes locaux)
 *    et un accès direct au lecteur d'affichage pour les écrans de l'usine.
 */
import { useState, type FormEvent } from 'react';
import { ChevronRight, LogIn, MonitorPlay } from 'lucide-react';
import { fieldErrors, loginSchema } from '@baladna/shared';
import { APP_NAME, APP_SLOGAN } from '../brand';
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

  // Nom en deux couleurs : « Baladna » en blanc, « ClickCast » en or (comme les autres applications Baladna).
  const [brandFirst, ...brandRest] = APP_NAME.split(' ');

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Panneau de marque (à gauche ; en haut sur petit écran) */}
      <section className="relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-brand to-brand-darker px-8 py-12 text-center text-white">
        <div aria-hidden className="pointer-events-none absolute -start-24 -top-24 size-96 rounded-full bg-white/5" />
        <div aria-hidden className="pointer-events-none absolute -end-28 -bottom-28 size-[26rem] rounded-full bg-white/5" />
        <img src="/logo-baladna.png" alt="Baladna" className="relative h-24 drop-shadow-xl lg:h-28" />
        <h1 className="relative mt-8 text-5xl leading-[1.1] font-extrabold lg:text-6xl" dir="ltr">
          <span className="block">{brandFirst}</span>
          <span className="block text-gold">{brandRest.join(' ')}</span>
        </h1>
        <p className="relative mt-6 text-lg font-bold" dir="ltr">
          {APP_SLOGAN}
        </p>
        <p className="relative mt-1 text-sm text-white/75">Baladna El Djazair · Baladna Qatar — {t('Plateforme interne')}</p>
      </section>

      {/* Connexion (à droite) */}
      <section className="relative flex items-center justify-center bg-slate-50 px-4 py-12">
        <LanguageSwitcher className="absolute top-5 end-6 flex gap-1" />
        <div className="w-full max-w-md">
          <form onSubmit={onSubmit} noValidate className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl sm:p-10">
            <h2 className="text-3xl font-extrabold text-brand-darker">{t('Connexion')}</h2>
            <p className="mt-2 text-slate-500">{t('Utilisez votre compte pour accéder au back-office RH.')}</p>

            <div className="mt-8 space-y-4">
              {message && <Alert kind="error">{message}</Alert>}
              <Field label={t('Adresse e-mail')} error={errors.email}>
                <input type="email" dir="ltr" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass(!!errors.email)} />
              </Field>
              <Field label={t('Mot de passe')} error={errors.password}>
                <input type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass(!!errors.password)} />
              </Field>
              <Button type="submit" loading={loading} className="w-full py-3 text-base">
                <LogIn className="size-5 rtl:rotate-180" /> {t('Se connecter')}
              </Button>
            </div>

            <p className="mt-6 text-center text-sm text-slate-400">{t('L’accès est accordé par un administrateur. En cas de problème, contactez votre administrateur IT.')}</p>
          </form>

          {/* Accès direct au lecteur, pour configurer un écran de l'usine (mini PC) */}
          <div className="my-6 flex items-center gap-4 text-xs font-bold tracking-wider text-slate-400 uppercase">
            <span className="h-px flex-1 bg-slate-200" /> {t('ou')} <span className="h-px flex-1 bg-slate-200" />
          </div>
          <a
            href="/player/"
            className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-sm transition hover:border-brand/40 hover:shadow-md"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand/10 text-brand">
              <MonitorPlay className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold text-brand-darker">{t('Ouvrir le lecteur d’affichage')}</span>
              <span className="block text-sm text-slate-500">{t('Pour un écran de l’usine (mini PC) : affiche le contenu en plein écran.')}</span>
            </span>
            <ChevronRight className="size-5 text-slate-400 rtl:rotate-180" />
          </a>
        </div>
      </section>
    </div>
  );
}
