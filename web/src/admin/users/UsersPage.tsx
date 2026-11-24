/**
 * Utilisateurs (privilège users.manage) : comptes, activation, mot de passe,
 * et attributions de rôles (rôle + entité + lieux : areas, zones, emplacements exacts).
 *
 * On ne voit et ne modifie que les attributions des entités que l'on gère ;
 * les autres sont affichées en lecture seule et conservées.
 * Un compte n'est jamais supprimé (il est désactivé) pour garder la trace de
 * ses actions dans l'historique.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Building2, Lock, Pencil, Plus, Trash2, UserPlus } from 'lucide-react';
import {
  fieldErrors,
  PASSWORD_MIN_LENGTH,
  userCreateSchema,
  userUpdateSchema,
  type AssignmentDto,
  type AssignmentInput,
  type RoleDto,
  type UserDto,
  type PlacesDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useAccess, useAuth, useUser } from '../auth';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';
import { RoleName } from '../roles/RoleName';
import { PlacePicker } from '../PlacePicker';
import { describePlaces } from '../ZoneTargetField';

/** Lieux (areas, zones, emplacements) de n'importe quelle entité accessible (l'en-tête d'entité est remplacé pour cet appel). */
function usePlacesByOrg() {
  const [cache, setCache] = useState<Record<string, PlacesDto>>({});
  const load = useCallback(
    (orgId: string) => {
      if (cache[orgId]) return;
      void api<PlacesDto>('/places', { headers: { 'X-Organization-Id': orgId } })
        .then((p) => setCache((c) => ({ ...c, [orgId]: p })))
        .catch(() => setCache((c) => ({ ...c, [orgId]: { areas: [], zones: [], locations: [] } })));
    },
    [cache],
  );
  return { placesOf: (orgId: string | null) => (orgId ? cache[orgId] : undefined), load };
}

interface Row extends AssignmentInput {
  key: string;
}
let seq = 0;
const noPlaces = { areaIds: [], zoneIds: [], locationIds: [] };
const newRow = (a: Partial<AssignmentInput> = {}): Row => ({ key: `a${++seq}`, roleId: '', organizationId: null, allZones: true, ...noPlaces, ...a });

/** Éditeur des attributions de rôles d'un compte. */
function AssignmentsEditor({ rows, setRows, roles }: { rows: Row[]; setRows: (rows: Row[]) => void; roles: RoleDto[] }) {
  const { t } = useT();
  const access = useAccess();
  const { org, orgs } = useOrg();
  const { placesOf, load } = usePlacesByOrg();
  const managedOrgs = orgs.filter((o) => access.canWholeOrg('users.manage', o.id));
  const canAll = access.canGlobally('users.manage');

  useEffect(() => rows.forEach((r) => r.organizationId && load(r.organizationId)), [rows, load]);

  const set = (key: string, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  /** Le rôle ne contient que des privilèges que l'on possède (sinon on ne peut pas le donner). */
  const grantable = (role: RoleDto, orgId: string | null) =>
    role.permissions.every((p) => (orgId === null ? access.canGlobally(p as never) : access.permissionsIn(orgId).has(p as never)));

  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const places = placesOf(r.organizationId);
        const roleChoices = roles.filter((ro) => ro.scope === 'GLOBAL' || ro.organizationId === r.organizationId);
        return (
          <div key={r.key} className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
              <Field label={t('Rôle')}>
                <select value={r.roleId} onChange={(e) => set(r.key, { roleId: e.target.value })} className={inputClass(!r.roleId)}>
                  <option value="">{t('— Choisir —')}</option>
                  {roleChoices.map((ro) => (
                    <option key={ro.id} value={ro.id} disabled={!grantable(ro, r.organizationId)}>
                      {t(ro.name)}
                      {!grantable(ro, r.organizationId) ? ` (${t('privilèges insuffisants')})` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('Entité')}>
                <select
                  value={r.organizationId ?? ''}
                  onChange={(e) => set(r.key, { organizationId: e.target.value || null, allZones: true, ...noPlaces })}
                  className={inputClass()}
                >
                  {canAll && <option value="">{t('Toutes les entités')}</option>}
                  {managedOrgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </Field>
              <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} className="self-end rounded p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={t('Retirer cette attribution')}>
                <Trash2 className="size-4" />
              </button>
            </div>
            {r.organizationId && (
              <div className="mt-2">
                <div className="flex flex-wrap gap-2 text-sm">
                  <label className="flex items-center gap-1.5">
                    <input type="radio" checked={r.allZones !== false} onChange={() => set(r.key, { allZones: true, ...noPlaces })} className="accent-brand" />
                    {t('Tous les lieux de l’entité')}
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input type="radio" checked={r.allZones === false} onChange={() => set(r.key, { allZones: false })} className="accent-brand" />
                    {t('Certains lieux seulement')}
                  </label>
                </div>
                {r.allZones === false && (
                  <div className="mt-2">
                    <p className="mb-2 text-xs text-slate-500">{t('Cochez une area pour cocher toutes ses zones et tous leurs emplacements, puis décochez ce que vous ne voulez pas.')}</p>
                    {places ? (
                      <PlacePicker
                        places={places}
                        value={{ areaIds: r.areaIds ?? [], zoneIds: r.zoneIds ?? [], locationIds: r.locationIds ?? [] }}
                        onChange={(p) => set(r.key, p)}
                        showScreens={false}
                      />
                    ) : (
                      <Spinner />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
      <Button variant="secondary" onClick={() => setRows([...rows, newRow({ organizationId: managedOrgs.some((o) => o.id === org.id) ? org.id : (managedOrgs[0]?.id ?? null) })])}>
        <Plus className="size-4" /> {t('Ajouter un rôle')}
      </Button>
    </div>
  );
}

/** Pastille lisible d'une attribution : « Publisher · Baladna Qatar · Production ». */
function AssignmentChip({ a, placesOf }: { a: AssignmentDto; placesOf?: (orgId: string) => PlacesDto | undefined }) {
  const { t } = useT();
  const { orgs } = useOrg();
  const orgName = a.organizationId ? (orgs.find((o) => o.id === a.organizationId)?.name ?? t('Autre entité')) : t('Toutes les entités');
  const count = a.areaIds.length + a.zoneIds.length + a.locationIds.length;
  const zones = a.allZones
    ? t('tous les lieux')
    : (a.organizationId && describePlaces(placesOf?.(a.organizationId) ?? null, a).join(', ')) || t('{n} lieu(x)', { n: count });
  return (
    <Badge className={a.roleKey === 'SUPER_ADMIN' ? 'bg-brand/10 text-brand' : 'bg-slate-100 text-slate-700'}>
      <RoleName role={{ key: a.roleKey, name: a.roleName }} compact /> · <Building2 className="size-3" /> {orgName} · {zones}
    </Badge>
  );
}

function UserForm({
  user,
  roles,
  onSaved,
  onCancel,
}: {
  user: UserDto | null;
  roles: RoleDto[];
  onSaved: (body: Record<string, unknown>) => Promise<void>;
  onCancel?: () => void;
}) {
  const { t } = useT();
  const access = useAccess();
  const { org } = useOrg();
  const manages = (orgId: string | null) => (orgId === null ? access.canGlobally('users.manage') : access.canWholeOrg('users.manage', orgId));
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [active, setActive] = useState(user?.active ?? true);
  const [rows, setRows] = useState<Row[]>(
    user
      ? user.assignments.filter((a) => manages(a.organizationId)).map((a) => newRow(a))
      : [newRow({ roleId: roles.find((r) => r.key === 'EDITOR')?.id ?? '', organizationId: org.id })],
  );
  const readOnly = user?.assignments.filter((a) => !manages(a.organizationId)) ?? [];
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const assignments = rows.map(({ key: _k, ...a }) => a);
    const body = user ? { name, active, password, assignments } : { name, email, password, assignments };
    const parsed = user ? userUpdateSchema.safeParse(body) : userCreateSchema.safeParse(body);
    const errs = parsed.success ? {} : fieldErrors(parsed.error);
    if (rows.some((r) => !r.roleId)) errs.assignments = 'Choisissez un rôle pour chaque attribution';
    setErrors(errs);
    setError(Object.keys(errs).some((k) => k.startsWith('assignments')) ? (errs.assignments ?? Object.entries(errs).find(([k]) => k.startsWith('assignments'))?.[1] ?? null) : null);
    if (!parsed.success || Object.keys(errs).length) return;
    setSaving(true);
    try {
      await onSaved(parsed.data);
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
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={t('Nom')} required error={errors.name}>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass(!!errors.name)} />
        </Field>
        <Field label={t('Adresse e-mail')} required={!user} error={errors.email} hint={user ? t('L’adresse ne peut pas être modifiée') : undefined}>
          <input type="email" dir="ltr" disabled={!!user} value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass(!!errors.email)} />
        </Field>
        <Field
          label={user ? t('Nouveau mot de passe (facultatif)') : t('Mot de passe provisoire')}
          required={!user}
          error={errors.password}
          hint={t('Au moins {n} caractères, dont une lettre et un chiffre.', { n: PASSWORD_MIN_LENGTH })}
        >
          <input type="text" dir="ltr" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass(!!errors.password)} />
        </Field>
      </div>

      <div>
        <span className="mb-1 block text-sm font-medium text-slate-700">{t('Rôles attribués')}</span>
        {readOnly.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Lock className="size-3.5" /> {t('Hors de votre périmètre (conservés) :')}
            {readOnly.map((a) => (
              <AssignmentChip key={a.id} a={a} />
            ))}
          </div>
        )}
        <AssignmentsEditor rows={rows} setRows={setRows} roles={roles} />
      </div>

      {user && (
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-4 accent-brand" />
          {t('Compte actif (décocher pour bloquer l’accès)')}
        </label>
      )}
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {!user && <UserPlus className="size-4" />} {user ? t('Enregistrer') : t('Créer le compte')}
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
  const { refresh } = useAuth();
  const { t, fmtDate } = useT();
  const { placesOf, load } = usePlacesByOrg();
  const [users, setUsers] = useState<UserDto[] | null>(null);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setUsers(await api<UserDto[]>('/users').catch(() => []));
  }, []);
  useEffect(() => {
    void reload();
    api<RoleDto[]>('/roles').then(setRoles).catch(() => undefined);
  }, [reload]);
  useEffect(() => users?.forEach((u) => u.assignments.forEach((a) => a.organizationId && !a.allZones && load(a.organizationId))), [users, load]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('Utilisateurs')}</h1>
          <p className="text-sm text-slate-500">{t('Chaque compte reçoit un ou plusieurs rôles, pour une entité (ou toutes) et pour tous ses lieux ou certains seulement (areas, zones, emplacements exacts).')}</p>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <UserPlus className="size-4" /> {t('Nouveau compte')}
          </Button>
        )}
      </div>
      {message && (
        <Alert kind="success" onClose={() => setMessage(null)}>
          {message}
        </Alert>
      )}

      {creating && roles.length > 0 && (
        <Card title={t('Nouveau compte')}>
          <UserForm
            user={null}
            roles={roles}
            onCancel={() => setCreating(false)}
            onSaved={async (body) => {
              const u = await api<UserDto>('/users', { method: 'POST', body });
              setCreating(false);
              setMessage(t('Compte créé pour {name}. Communiquez-lui son mot de passe provisoire : il pourra le changer dans « Mon compte ».', { name: u.name }));
              await reload();
            }}
          />
        </Card>
      )}

      <Card title={t('Comptes')}>
        {users === null ? (
          <Spinner />
        ) : (
          <ul className="divide-y divide-slate-100">
            {users.map((u) =>
              editingId === u.id ? (
                <li key={u.id} className="py-4">
                  <UserForm
                    user={u}
                    roles={roles}
                    onCancel={() => setEditingId(null)}
                    onSaved={async (body) => {
                      await api(`/users/${u.id}`, { method: 'PUT', body });
                      setEditingId(null);
                      setMessage(t('Compte de {name} modifié.', { name: u.name }));
                      await reload();
                      if (u.id === me.id) await refresh(); // mes propres droits ont pu changer
                    }}
                  />
                </li>
              ) : (
                <li key={u.id} className={cn('flex flex-wrap items-start gap-4 py-3', !u.active && 'opacity-60')}>
                  <div className="min-w-56 flex-1">
                    <div className="font-semibold text-slate-800">
                      {u.name} {u.id === me.id && <span className="text-xs font-normal text-slate-400">({t('vous')})</span>}
                      {!u.active && <Badge className="ms-2 bg-slate-200 text-slate-600">{t('Désactivé')}</Badge>}
                      {u.lockedUntil && (
                        <Badge className="ms-2 bg-red-100 text-red-700">
                          <Lock className="size-3" /> {t('Bloqué (trop d’échecs)')}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500" dir="ltr">
                      {u.email}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {u.assignments.length ? u.assignments.map((a) => <AssignmentChip key={a.id} a={a} placesOf={placesOf} />) : <span className="text-xs text-red-600">{t('Aucun rôle')}</span>}
                    </div>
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
