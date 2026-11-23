/**
 * Utilisateurs du back-office (Administrateur) : création, rôle, activation,
 * réinitialisation du mot de passe. Un compte n'est jamais supprimé (il est
 * désactivé) pour garder la trace de ses actions dans l'historique.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Lock, Pencil, UserPlus } from 'lucide-react';
import {
  fieldErrors,
  PASSWORD_MIN_LENGTH,
  ROLE_LABELS,
  ROLES,
  userCreateSchema,
  userUpdateSchema,
  type Role,
  type UserDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useUser } from '../auth';
import { useT } from '../i18n';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';

const ROLE_HINTS: Record<Role, string> = {
  ADMIN: 'Tout gérer : contenus, écrans, utilisateurs, veille',
  VALIDATOR: 'Valide ou refuse les contenus, publie directement',
  EDITOR: 'Crée les contenus et les soumet à validation',
};

interface Draft {
  name: string;
  email: string;
  role: Role;
  active: boolean;
  password: string;
}
const emptyDraft: Draft = { name: '', email: '', role: 'EDITOR', active: true, password: '' };

function UserForm({
  initial,
  isNew,
  onSaved,
  onCancel,
}: {
  initial: Draft;
  isNew: boolean;
  onSaved: (body: Record<string, unknown>) => Promise<void>;
  onCancel?: () => void;
}) {
  const { t } = useT();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = isNew ? userCreateSchema.safeParse(draft) : userUpdateSchema.safeParse(draft);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setError(null);
    setSaving(true);
    try {
      await onSaved(parsed.data);
      if (isNew) setDraft(emptyDraft);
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
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('Nom')} required error={errors.name}>
          <input value={draft.name} onChange={(e) => set({ name: e.target.value })} className={inputClass(!!errors.name)} />
        </Field>
        <Field label={t('Adresse e-mail')} required={isNew} error={errors.email} hint={isNew ? undefined : t('L’adresse ne peut pas être modifiée')}>
          <input type="email" dir="ltr" disabled={!isNew} value={draft.email} onChange={(e) => set({ email: e.target.value })} className={inputClass(!!errors.email)} />
        </Field>
        <Field label={t('Rôle')} error={errors.role} hint={t(ROLE_HINTS[draft.role])}>
          <select value={draft.role} onChange={(e) => set({ role: e.target.value as Role })} className={inputClass()}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {t(ROLE_LABELS[r])}
              </option>
            ))}
          </select>
        </Field>
        <Field
          label={isNew ? t('Mot de passe provisoire') : t('Nouveau mot de passe (facultatif)')}
          required={isNew}
          error={errors.password}
          hint={t('Au moins {n} caractères, dont une lettre et un chiffre.', { n: PASSWORD_MIN_LENGTH })}
        >
          <input type="text" dir="ltr" autoComplete="new-password" value={draft.password} onChange={(e) => set({ password: e.target.value })} className={inputClass(!!errors.password)} />
        </Field>
      </div>
      {!isNew && (
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} className="size-4 accent-brand" />
          {t('Compte actif (décocher pour bloquer l’accès)')}
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {isNew && <UserPlus className="size-4" />} {isNew ? t('Créer le compte') : t('Enregistrer')}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t('Annuler')}
          </Button>
        )}
      </div>
    </form>
  );
}

export function UsersPage() {
  const me = useUser();
  const { t, fmtDate } = useT();
  const [users, setUsers] = useState<UserDto[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setUsers(await api<UserDto[]>('/users').catch(() => []));
  }, []);
  useEffect(() => void load(), [load]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Utilisateurs')}</h1>
        <p className="text-sm text-slate-500">{t('Comptes du back-office et leurs rôles. Un compte n’est jamais supprimé : désactivez-le.')}</p>
      </div>
      {message && (
        <Alert kind="success" onClose={() => setMessage(null)}>
          {message}
        </Alert>
      )}

      <Card title={t('Nouveau compte')}>
        <UserForm
          initial={emptyDraft}
          isNew
          onSaved={async (body) => {
            const u = await api<UserDto>('/users', { method: 'POST', body });
            setMessage(t('Compte créé pour {name}. Communiquez-lui son mot de passe provisoire : il pourra le changer dans « Mon compte ».', { name: u.name }));
            await load();
          }}
        />
      </Card>

      <Card title={t('Comptes')}>
        {users === null ? (
          <Spinner />
        ) : (
          <ul className="divide-y divide-slate-100">
            {users.map((u) =>
              editingId === u.id ? (
                <li key={u.id} className="py-4">
                  <UserForm
                    initial={{ name: u.name, email: u.email, role: u.role, active: u.active, password: '' }}
                    isNew={false}
                    onCancel={() => setEditingId(null)}
                    onSaved={async (body) => {
                      await api(`/users/${u.id}`, { method: 'PUT', body });
                      setEditingId(null);
                      setMessage(t('Compte de {name} modifié.', { name: u.name }));
                      await load();
                    }}
                  />
                </li>
              ) : (
                <li key={u.id} className={cn('flex flex-wrap items-center gap-4 py-3', !u.active && 'opacity-60')}>
                  <div className="min-w-48 flex-1">
                    <div className="font-semibold text-slate-800">
                      {u.name} {u.id === me.id && <span className="text-xs font-normal text-slate-400">({t('vous')})</span>}
                    </div>
                    <div className="text-xs text-slate-500" dir="ltr">
                      {u.email}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge className={u.role === 'ADMIN' ? 'bg-brand/10 text-brand' : u.role === 'VALIDATOR' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}>
                      {t(ROLE_LABELS[u.role])}
                    </Badge>
                    {!u.active && <Badge className="bg-slate-200 text-slate-600">{t('Désactivé')}</Badge>}
                    {u.lockedUntil && (
                      <Badge className="bg-red-100 text-red-700">
                        <Lock className="size-3" /> {t('Bloqué (trop d’échecs)')}
                      </Badge>
                    )}
                  </div>
                  <div className="w-48 text-xs text-slate-500">
                    {t('Dernière connexion :')} {u.lastLoginAt ? fmtDate(u.lastLoginAt) : t('jamais')}
                  </div>
                  <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={() => setEditingId(u.id)}>
                    <Pencil className="size-4" />
                  </Button>
                </li>
              ),
            )}
          </ul>
        )}
      </Card>
    </div>
  );
}
