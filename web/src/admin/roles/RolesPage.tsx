/**
 * Rôles et privilèges (privilège roles.manage).
 *
 * Trois vues :
 *  - « Rôles » : une carte par rôle (modifier, dupliquer, supprimer) ;
 *  - « Tableau des privilèges » : tous les privilèges × tous les rôles, modifiable
 *    directement case par case, puis enregistré en une fois ;
 *  - « Droits par personne » : pour un utilisateur, la liste de ses privilèges
 *    réels dans l'entité, avec le rôle qui donne chacun (privilège users.manage).
 *
 * Règles :
 *  - Rôle multi-entité : utilisable dans toutes les entités (réservé à qui gère
 *    les rôles de toutes les entités). Rôle propre à une entité : n'existe que là.
 *  - Les rôles système gardent leur nom ; leurs privilèges sont modifiables, sauf
 *    le Super Admin, verrouillé.
 *  - On ne peut cocher que des privilèges que l'on possède.
 *  - Cocher un privilège coche aussi ceux dont il a besoin (ex. « Voir ») ; décocher
 *    un privilège décoche ceux qui en dépendent.
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, KeyRound, LayoutGrid, Lock, Pencil, Plus, Search, Table2, Trash2, UserRound, Users } from 'lucide-react';
import {
  ALL_PERMISSIONS,
  dependentsOf,
  fieldErrors,
  GLOBAL_ONLY_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_REQUIRES,
  PERMISSION_SECTIONS,
  roleSchema,
  withRequirements,
  type Permission,
  type RoleDto,
  type UserDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useAccess } from '../auth';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';
import { RoleName } from './RoleName';

interface Draft {
  id: string | null;
  key: string | null;
  name: string;
  description: string;
  scope: 'GLOBAL' | 'ENTITY';
  permissions: string[];
}

type PermDef = (typeof PERMISSION_GROUPS)[number]['permissions'][number];
const LABEL_OF = new Map<string, string>(PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => [p.key, p.label] as const)));

/** Peut-on cocher ce privilège dans un rôle de cette portée ? (on ne donne que ce que l'on possède) */
function useAllowed() {
  const access = useAccess();
  return useCallback(
    (p: Permission, orgId: string | null) =>
      (orgId === null ? access.canGlobally(p) : access.permissionsIn(orgId).has(p)) && !(orgId !== null && GLOBAL_ONLY_PERMISSIONS.includes(p)),
    [access],
  );
}

/** Coche / décoche un privilège en tenant compte des dépendances. */
function togglePerm(perms: string[], p: Permission, on: boolean, allowed: (p: Permission) => boolean): string[] {
  if (on) return [...new Set([...perms, ...withRequirements([p]).filter((x) => x === p || allowed(x))])];
  const drop = new Set<string>([p, ...dependentsOf(p)]);
  return perms.filter((x) => !drop.has(x));
}

/** Le texte recherché apparaît-il dans le privilège (libellé, explication, module) ? */
function matches(q: string, groupLabel: string, p: PermDef, t: (s: string) => string) {
  if (!q) return true;
  const hay = [groupLabel, p.label, p.hint].map((s) => t(s)).join(' ').toLowerCase();
  return hay.includes(q.toLowerCase());
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useT();
  return (
    <label className="relative block w-full max-w-sm">
      <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={t('Rechercher un privilège…')} aria-label={t('Rechercher un privilège…')} className={cn(inputClass(), 'ps-9')} />
    </label>
  );
}

// =====================================================================
// Éditeur d'un rôle
// =====================================================================
function RoleEditor({ draft: initial, onSaved, onCancel }: { draft: Draft; onSaved: () => Promise<void>; onCancel: () => void }) {
  const { t } = useT();
  const access = useAccess();
  const { org } = useOrg();
  const allowedIn = useAllowed();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const isSystem = !!draft.key;
  const orgId = draft.scope === 'GLOBAL' ? null : org.id;
  const canGlobal = access.canGlobally('roles.manage');
  const allowed = (p: Permission) => allowedIn(p, orgId);
  const toggle = (p: Permission) => setDraft((d) => ({ ...d, permissions: togglePerm(d.permissions, p, !d.permissions.includes(p), allowed) }));
  const allowedList = ALL_PERMISSIONS.filter(allowed);
  const count = draft.permissions.filter((p) => (ALL_PERMISSIONS as string[]).includes(p)).length;

  async function save() {
    const body = { name: draft.name, description: draft.description, scope: draft.scope, organizationId: orgId, permissions: draft.permissions };
    const parsed = roleSchema.safeParse(body);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api(draft.id ? `/roles/${draft.id}` : '/roles', { method: draft.id ? 'PUT' : 'POST', body: parsed.data });
      await onSaved();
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
    <div className="space-y-5">
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('Nom du rôle')} required error={errors.name} hint={isSystem ? t('Nom international d’un rôle système : non modifiable') : undefined}>
          <input value={draft.name} disabled={isSystem} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t('Ex. Communication Qatar')} className={inputClass(!!errors.name)} />
        </Field>
        <Field label={t('Description')} error={errors.description}>
          <input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={inputClass(!!errors.description)} />
        </Field>
      </div>

      {!isSystem && (
        <fieldset>
          <legend className="mb-1 block text-sm font-medium text-slate-700">{t('Portée du rôle')}</legend>
          <div className="flex flex-wrap gap-2">
            {[
              { v: 'GLOBAL' as const, label: t('Multi-entité (utilisable dans toutes les entités)'), ok: canGlobal },
              { v: 'ENTITY' as const, label: t('Propre à l’entité {name}', { name: org.name }), ok: true },
            ].map((o) => (
              <label
                key={o.v}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium',
                  draft.scope === o.v ? 'border-brand bg-brand/5 text-brand' : 'border-slate-300 text-slate-600',
                  (!o.ok || !!draft.id) && 'opacity-60',
                )}
              >
                <input type="radio" disabled={!o.ok || !!draft.id} checked={draft.scope === o.v} onChange={() => setDraft({ ...draft, scope: o.v })} className="accent-brand" />
                {o.label}
              </label>
            ))}
          </div>
          {draft.id && <p className="mt-1 text-xs text-slate-500">{t('La portée ne peut plus être changée après la création.')}</p>}
        </fieldset>
      )}

      {/* Barre d'outils : recherche, compteur, tout cocher / décocher */}
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} />
        <span className="text-sm font-medium text-slate-600">{t('{n} / {total} privilèges cochés', { n: count, total: ALL_PERMISSIONS.length })}</span>
        <div className="ms-auto flex gap-2">
          <Button variant="secondary" onClick={() => setDraft((d) => ({ ...d, permissions: [...new Set([...d.permissions, ...allowedList])] }))}>
            {t('Tout cocher')}
          </Button>
          <Button variant="secondary" onClick={() => setDraft((d) => ({ ...d, permissions: [] }))}>
            {t('Tout décocher')}
          </Button>
        </div>
      </div>

      {/* Privilèges, par section puis par module */}
      <div className="space-y-4">
        {PERMISSION_SECTIONS.map((section) => {
          const groups = PERMISSION_GROUPS.filter((g) => g.section === section.key && g.permissions.some((p) => matches(query, g.label, p, t)));
          if (groups.length === 0) return null;
          return (
            <section key={section.key}>
              <h3 className="mb-1.5 text-xs font-bold tracking-wide text-slate-500 uppercase">{t(section.label)}</h3>
              <div className="overflow-hidden rounded-lg border border-slate-200">
                {groups.map((g) => {
                  const perms = g.permissions.map((p) => p.key as Permission);
                  const checked = perms.filter((p) => draft.permissions.includes(p)).length;
                  const all = checked === perms.length;
                  return (
                    <div key={g.key} className="grid gap-2 border-b border-slate-100 p-3 last:border-0 md:grid-cols-[230px_1fr]">
                      <label className="flex items-start gap-2 text-sm font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={all}
                          ref={(el) => {
                            if (el) el.indeterminate = checked > 0 && !all;
                          }}
                          disabled={!perms.some(allowed)}
                          onChange={() =>
                            setDraft((d) => ({
                              ...d,
                              permissions: all
                                ? perms.reduce((acc, p) => togglePerm(acc, p, false, allowed), d.permissions)
                                : perms.filter(allowed).reduce((acc, p) => togglePerm(acc, p, true, allowed), d.permissions),
                            }))
                          }
                          className="mt-0.5 size-4 accent-brand"
                        />
                        <span>
                          {t(g.label)}
                          <span className="ms-1.5 text-xs font-normal text-slate-400">
                            {checked}/{perms.length}
                          </span>
                        </span>
                      </label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {g.permissions
                          .filter((p) => matches(query, g.label, p, t))
                          .map((p) => {
                            const ok = allowed(p.key);
                            const needs = PERMISSION_REQUIRES[p.key as Permission];
                            return (
                              <label
                                key={p.key}
                                className={cn('flex items-start gap-2 rounded-md p-1.5 text-sm', ok ? 'text-slate-700 hover:bg-slate-50' : 'text-slate-400')}
                                title={ok ? undefined : t('Vous ne possédez pas ce privilège')}
                              >
                                <input type="checkbox" checked={draft.permissions.includes(p.key)} disabled={!ok} onChange={() => toggle(p.key)} className="mt-0.5 size-4 shrink-0 accent-brand" />
                                <span>
                                  <span className="font-medium">{t(p.label)}</span>
                                  <span className="block text-xs text-slate-500">{t(p.hint)}</span>
                                  {needs && (
                                    <span className="block text-[11px] text-slate-400">
                                      {t('Demande aussi :')} {needs.map((n) => t(LABEL_OF.get(n) ?? n)).join(', ')}
                                    </span>
                                  )}
                                </span>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">
        {t('« Valider » et « Publier » s’appliquent aux zones attribuées à chaque personne : un rôle donné pour certaines zones ne vaut que pour ces zones.')}{' '}
        {t('Cocher un privilège coche aussi ceux dont il a besoin ; décocher un privilège décoche ceux qui en dépendent.')}
      </p>

      <div className="flex gap-2">
        <Button loading={saving} onClick={() => void save()}>
          {t('Enregistrer')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('Annuler')}
        </Button>
      </div>
    </div>
  );
}

// =====================================================================
// Tableau des privilèges : privilèges × rôles, modifiable
// =====================================================================
function PermissionMatrix({ roles, manageable, onSaved }: { roles: RoleDto[]; manageable: (r: RoleDto) => boolean; onSaved: (n: number) => Promise<void> }) {
  const { t } = useT();
  const allowedIn = useAllowed();
  const [query, setQuery] = useState('');
  /** Privilèges modifiés (non encore enregistrés), par rôle. */
  const [changes, setChanges] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const permsOf = (r: RoleDto) => changes[r.id] ?? r.permissions;
  const allowedFor = (r: RoleDto) => (p: Permission) => allowedIn(p, r.scope === 'GLOBAL' ? null : r.organizationId);
  const editable = (r: RoleDto, p: Permission) => manageable(r) && allowedFor(r)(p);
  const changedRoles = roles.filter((r) => {
    const c = changes[r.id];
    return c && (c.length !== r.permissions.length || c.some((p) => !r.permissions.includes(p)));
  });

  function toggle(r: RoleDto, p: Permission) {
    const current = permsOf(r);
    setChanges((c) => ({ ...c, [r.id]: togglePerm(current, p, !current.includes(p), allowedFor(r)) }));
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      for (const r of changedRoles) {
        await api(`/roles/${r.id}`, {
          method: 'PUT',
          body: { name: r.name, description: r.description ?? '', scope: r.scope, organizationId: r.organizationId, permissions: changes[r.id] },
        });
      }
      const n = changedRoles.length;
      setChanges({});
      await onSaved(n);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Enregistrement impossible');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} />
        <p className="text-sm text-slate-500">{t('Cochez ou décochez directement les cases, puis enregistrez. Les cases grisées ne sont pas modifiables par vous.')}</p>
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {changedRoles.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 shadow-sm">
          <span className="text-sm font-medium text-amber-900">
            {t('{n} rôle(s) modifié(s) :', { n: changedRoles.length })} {changedRoles.map((r) => r.name).join(', ')}
          </span>
          <div className="ms-auto flex gap-2">
            <Button loading={saving} onClick={() => void save()}>
              {t('Enregistrer les modifications')}
            </Button>
            <Button variant="ghost" onClick={() => setChanges({})}>
              {t('Annuler')}
            </Button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50">
              <th className="sticky start-0 z-10 min-w-72 border-b border-slate-200 bg-slate-50 px-3 py-2 text-start font-semibold text-slate-700">{t('Privilège')}</th>
              {roles.map((r) => (
                <th key={r.id} className="min-w-24 border-b border-s border-slate-200 px-2 py-2 text-center align-bottom text-xs font-semibold text-slate-700">
                  <div className="flex flex-col items-center gap-1">
                    {r.locked && <Lock className="size-3 text-slate-400" />}
                    <span className="leading-tight">{r.name}</span>
                    <span className="font-normal text-slate-400">
                      {permsOf(r).filter((p) => (ALL_PERMISSIONS as string[]).includes(p)).length}/{ALL_PERMISSIONS.length}
                    </span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_SECTIONS.map((section) => {
              const groups = PERMISSION_GROUPS.filter((g) => g.section === section.key && g.permissions.some((p) => matches(query, g.label, p, t)));
              if (groups.length === 0) return null;
              return (
                <Fragment key={section.key}>
                  <tr>
                    <td colSpan={roles.length + 1} className="bg-slate-800 px-3 py-1.5 text-xs font-bold tracking-wide text-white uppercase">
                      {t(section.label)}
                    </td>
                  </tr>
                  {groups.map((g) => (
                    <Fragment key={g.key}>
                      <tr>
                        <td colSpan={roles.length + 1} className="bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                          {t(g.label)}
                        </td>
                      </tr>
                      {g.permissions
                        .filter((p) => matches(query, g.label, p, t))
                        .map((p) => (
                          <tr key={p.key} className="hover:bg-slate-50">
                            <td className="sticky start-0 z-10 border-b border-slate-100 bg-white px-3 py-1.5" title={t(p.hint)}>
                              <span className="text-slate-800">{t(p.label)}</span>
                              <span className="block text-[11px] leading-tight text-slate-400">{t(p.hint)}</span>
                            </td>
                            {roles.map((r) => {
                              const on = permsOf(r).includes(p.key);
                              const changed = !!changes[r.id] && on !== r.permissions.includes(p.key);
                              const ok = editable(r, p.key);
                              return (
                                <td key={r.id} className={cn('border-s border-b border-slate-100 text-center', changed && 'bg-amber-100')}>
                                  {ok ? (
                                    <input
                                      type="checkbox"
                                      checked={on}
                                      onChange={() => toggle(r, p.key)}
                                      aria-label={`${r.name} — ${t(p.label)}`}
                                      className="size-4 cursor-pointer accent-brand"
                                    />
                                  ) : on ? (
                                    <Check className="mx-auto size-4 text-slate-400" aria-label={t('Oui')} />
                                  ) : (
                                    <span className="text-slate-300" aria-label={t('Non')}>
                                      –
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                    </Fragment>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// =====================================================================
// Droits par personne
// =====================================================================
function UserRights({ roles }: { roles: RoleDto[] }) {
  const { t } = useT();
  const { org, orgs } = useOrg();
  const [users, setUsers] = useState<UserDto[] | null>(null);
  const [userId, setUserId] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    api<UserDto[]>('/users')
      .then((u) => setUsers(u.sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setUsers([]));
  }, []);
  const user = users?.find((u) => u.id === userId) ?? null;

  /** Attributions valables dans l'entité courante, et privilèges donnés par chacune. */
  const grants = useMemo(() => {
    if (!user) return [];
    return user.assignments
      .filter((a) => a.organizationId === null || a.organizationId === org.id)
      .map((a) => ({ a, role: roles.find((r) => r.id === a.roleId) }))
      .filter((x): x is { a: (typeof user.assignments)[number]; role: RoleDto } => !!x.role);
  }, [user, roles, org.id]);
  const scopeLabel = (a: UserDto['assignments'][number]) =>
    [
      a.organizationId === null ? t('Toutes les entités') : (orgs.find((o) => o.id === a.organizationId)?.name ?? org.name),
      a.allZones ? t('tous les lieux') : t('{n} lieu(x) précis', { n: a.areaIds.length + a.zoneIds.length + a.locationIds.length }),
    ].join(' · ');

  if (users === null) return <Spinner />;
  const total = new Set(grants.flatMap((g) => g.role.permissions)).size;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label={t('Personne')}>
          <select value={userId} onChange={(e) => setUserId(e.target.value)} className={cn(inputClass(), 'min-w-72')}>
            <option value="">{t('Choisir une personne…')}</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} — {u.email}
                {u.active ? '' : ` (${t('désactivé')})`}
              </option>
            ))}
          </select>
        </Field>
        {user && <SearchBox value={query} onChange={setQuery} />}
      </div>
      {!user ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          {t('Choisissez une personne pour voir exactement ce qu’elle peut faire dans l’entité {name}, et quel rôle lui donne chaque droit.', { name: org.name })}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {grants.length === 0 && <Badge className="bg-red-100 text-red-800">{t('Aucun rôle dans cette entité')}</Badge>}
            {grants.map(({ a, role }) => (
              <Badge key={a.id} className="bg-brand/10 text-brand">
                <KeyRound className="size-3" /> {role.name} <span className="font-normal opacity-75">· {scopeLabel(a)}</span>
              </Badge>
            ))}
            <span className="text-sm text-slate-500">{t('{n} / {total} privilèges', { n: total, total: ALL_PERMISSIONS.length })}</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {PERMISSION_GROUPS.filter((g) => g.permissions.some((p) => matches(query, g.label, p, t))).map((g) => (
              <div key={g.key} className="grid gap-2 border-b border-slate-100 p-3 last:border-0 md:grid-cols-[200px_1fr]">
                <div className="text-sm font-semibold text-slate-800">{t(g.label)}</div>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {g.permissions
                    .filter((p) => matches(query, g.label, p, t))
                    .map((p) => {
                      const from = grants.filter((x) => x.role.permissions.includes(p.key));
                      return (
                        <li key={p.key} className={cn('flex items-start gap-2 text-sm', from.length ? 'text-slate-800' : 'text-slate-400')}>
                          {from.length ? <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" /> : <span className="mt-0.5 inline-block size-4 shrink-0 text-center">–</span>}
                          <span>
                            {t(p.label)}
                            {from.length > 0 && (
                              <span className="block text-[11px] text-slate-500">
                                {t('par')} {from.map((x) => `${x.role.name} (${scopeLabel(x.a)})`).join(', ')}
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                </ul>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// =====================================================================
// Page
// =====================================================================
type View = 'cards' | 'matrix' | 'users';

export function RolesPage() {
  const { t } = useT();
  const { org, orgs } = useOrg();
  const access = useAccess();
  const [roles, setRoles] = useState<RoleDto[] | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [view, setView] = useState<View>('cards');
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const canSeeUsers = access.can('users.manage', org.id);

  const load = useCallback(async () => setRoles(await api<RoleDto[]>('/roles').catch(() => [])), []);
  useEffect(() => void load(), [load]);

  /** Peut modifier ce rôle (multi-entité : gestion globale ; propre à une entité : gestion dans l'entité). */
  const manageable = (r: RoleDto) => !r.locked && (r.organizationId === null ? access.canGlobally('roles.manage') : access.canWholeOrg('roles.manage', r.organizationId));

  async function remove(r: RoleDto) {
    if (!window.confirm(t('Supprimer le rôle « {name} » ?', { name: r.name }))) return;
    try {
      await api(`/roles/${r.id}`, { method: 'DELETE' });
      setMessage({ kind: 'success', text: t('Rôle « {name} » supprimé.', { name: r.name }) });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Suppression impossible' });
    }
  }

  const blank = (): Draft => ({ id: null, key: null, name: '', description: '', scope: access.canGlobally('roles.manage') ? 'GLOBAL' : 'ENTITY', permissions: [] });

  const VIEWS: { id: View; label: string; icon: typeof LayoutGrid }[] = [
    { id: 'cards', label: 'Rôles', icon: LayoutGrid },
    { id: 'matrix', label: 'Tableau des privilèges', icon: Table2 },
    ...(canSeeUsers ? [{ id: 'users' as const, label: 'Droits par personne', icon: UserRound }] : []),
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <KeyRound className="size-6" /> {t('Rôles et privilèges')}
          </h1>
          <p className="text-sm text-slate-500">{t('Un rôle regroupe des privilèges. Attribuez-le ensuite à des personnes dans « Utilisateurs », pour une entité et des zones.')}</p>
        </div>
        {!editing && (
          <Button
            onClick={() => {
              setView('cards');
              setEditing(blank());
            }}
          >
            <Plus className="size-4" /> {t('Nouveau rôle')}
          </Button>
        )}
      </div>
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {!editing && (
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/60 p-1" role="tablist">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={view === v.id}
              onClick={() => setView(v.id)}
              className={cn('inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium', view === v.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}
            >
              <v.icon className="size-4" /> {t(v.label)}
            </button>
          ))}
        </div>
      )}

      {editing && (
        <Card title={editing.id ? t('Modifier « {name} »', { name: editing.name }) : t('Nouveau rôle')}>
          <RoleEditor
            draft={editing}
            onCancel={() => setEditing(null)}
            onSaved={async () => {
              setEditing(null);
              setMessage({ kind: 'success', text: t('Rôle enregistré. Les droits des personnes concernées s’appliquent à leur prochaine action.') });
              await load();
            }}
          />
        </Card>
      )}

      {roles === null ? (
        <Spinner />
      ) : editing ? null : view === 'matrix' ? (
        <PermissionMatrix
          roles={roles}
          manageable={manageable}
          onSaved={async (n) => {
            setMessage({ kind: 'success', text: t('{n} rôle(s) enregistré(s). Les droits des personnes concernées s’appliquent à leur prochaine action.', { n }) });
            await load();
          }}
        />
      ) : view === 'users' ? (
        <UserRights roles={roles} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.map((r) => {
            const n = r.permissions.filter((p) => (ALL_PERMISSIONS as string[]).includes(p)).length;
            return (
              <article key={r.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="text-lg">
                    <RoleName role={r} />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {r.locked && (
                      <Badge className="bg-slate-800 text-white">
                        <Lock className="size-3" /> {t('Verrouillé')}
                      </Badge>
                    )}
                    {r.key && <Badge className="bg-brand/10 text-brand">{t('Rôle système')}</Badge>}
                    <Badge className={r.scope === 'GLOBAL' ? 'bg-sky-100 text-sky-800' : 'bg-amber-100 text-amber-800'}>
                      {r.scope === 'GLOBAL' ? t('Multi-entité') : (orgs.find((o) => o.id === r.organizationId)?.name ?? org.name)}
                    </Badge>
                  </div>
                </div>
                <p className="mt-1 text-sm text-slate-600">{r.description ? t(r.description) : '—'}</p>
                {/* Jauge : part des privilèges accordés */}
                <div className="mt-3">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>{t('Privilèges')}</span>
                    <span>
                      {n}/{ALL_PERMISSIONS.length}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${(n / ALL_PERMISSIONS.length) * 100}%` }} />
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1">
                  {PERMISSION_GROUPS.filter((g) => g.permissions.some((p) => r.permissions.includes(p.key))).map((g) => (
                    <span key={g.key} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                      {t(g.label)} ({g.permissions.filter((p) => r.permissions.includes(p.key)).length}/{g.permissions.length})
                    </span>
                  ))}
                </div>
                <div className="mt-auto flex items-center justify-between pt-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" /> {t('{n} attribution(s)', { n: r.userCount })}
                  </span>
                  <div className="flex gap-1">
                    {manageable(r) && (
                      <Button
                        variant="ghost"
                        className="px-2.5"
                        title={t('Modifier')}
                        onClick={() => setEditing({ id: r.id, key: r.key, name: r.name, description: r.description ? t(r.description) : '', scope: r.scope, permissions: r.permissions })}
                      >
                        <Pencil className="size-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      className="px-2.5"
                      title={t('Dupliquer (créer un rôle personnalisé à partir de celui-ci)')}
                      onClick={() =>
                        setEditing({
                          ...blank(),
                          name: `${r.name} (${t('copie')})`,
                          description: r.description ? t(r.description) : '',
                          permissions: r.permissions.filter((p) => !(blank().scope === 'ENTITY' && GLOBAL_ONLY_PERMISSIONS.includes(p as Permission))),
                        })
                      }
                    >
                      <Copy className="size-4" />
                    </Button>
                    {manageable(r) && !r.key && (
                      <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} onClick={() => void remove(r)}>
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
