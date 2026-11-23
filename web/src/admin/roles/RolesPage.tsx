/**
 * Rôles et privilèges (privilège roles.manage).
 *
 * Chaque rôle est une liste de privilèges, cochés module par module.
 *  - Rôle multi-entité : utilisable dans toutes les entités (réservé à qui
 *    gère les rôles de toutes les entités).
 *  - Rôle propre à une entité : n'existe que dans l'entité courante.
 * Les rôles système (Super Admin, Admin, Publisher, Editor, Device Manager,
 * Viewer) gardent leur nom ; leurs privilèges sont modifiables, sauf le
 * Super Admin, verrouillé. On ne peut cocher que des privilèges que l'on possède.
 */
import { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Lock, Pencil, Plus, Trash2, Users } from 'lucide-react';
import {
  fieldErrors,
  GLOBAL_ONLY_PERMISSIONS,
  PERMISSION_GROUPS,
  roleSchema,
  type Permission,
  type RoleDto,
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

function RoleEditor({ draft: initial, onSaved, onCancel }: { draft: Draft; onSaved: () => Promise<void>; onCancel: () => void }) {
  const { t } = useT();
  const access = useAccess();
  const { org } = useOrg();
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isSystem = !!draft.key;
  const orgId = draft.scope === 'GLOBAL' ? null : org.id;
  const canGlobal = access.canGlobally('roles.manage');

  /** On ne peut cocher que les privilèges que l'on possède (dans l'entité, ou partout pour un rôle multi-entité). */
  const allowed = (p: Permission) =>
    (orgId === null ? access.canGlobally(p) : access.permissionsIn(orgId).has(p)) && !(orgId !== null && GLOBAL_ONLY_PERMISSIONS.includes(p));
  const toggle = (p: string) => setDraft((d) => ({ ...d, permissions: d.permissions.includes(p) ? d.permissions.filter((x) => x !== p) : [...d.permissions, p] }));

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

      {/* Grille des privilèges */}
      <div className="overflow-hidden rounded-lg border border-slate-200">
        {PERMISSION_GROUPS.map((g) => {
          const perms = g.permissions.map((p) => p.key);
          const all = perms.every((p) => draft.permissions.includes(p));
          return (
            <div key={g.key} className="grid gap-2 border-b border-slate-100 p-3 last:border-0 md:grid-cols-[220px_1fr]">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={all}
                  disabled={!perms.some(allowed)}
                  onChange={() =>
                    setDraft((d) => ({
                      ...d,
                      permissions: all ? d.permissions.filter((p) => !perms.includes(p as Permission)) : [...new Set([...d.permissions, ...perms.filter(allowed)])],
                    }))
                  }
                  className="size-4 accent-brand"
                />
                {t(g.label)}
              </label>
              <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                {g.permissions.map((p) => (
                  <label key={p.key} className={cn('flex items-center gap-1.5 text-sm', allowed(p.key) ? 'text-slate-700' : 'text-slate-400')} title={allowed(p.key) ? undefined : t('Vous ne possédez pas ce privilège')}>
                    <input type="checkbox" checked={draft.permissions.includes(p.key)} disabled={!allowed(p.key)} onChange={() => toggle(p.key)} className="size-4 accent-brand" />
                    {t(p.label)}
                  </label>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">{t('« Valider » et « Publier » s’appliquent aux zones attribuées à chaque personne : un rôle donné pour certaines zones ne vaut que pour ces zones.')}</p>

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

export function RolesPage() {
  const { t } = useT();
  const { org, orgs } = useOrg();
  const access = useAccess();
  const [roles, setRoles] = useState<RoleDto[] | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <KeyRound className="size-6" /> {t('Rôles et privilèges')}
          </h1>
          <p className="text-sm text-slate-500">{t('Un rôle regroupe des privilèges. Attribuez-le ensuite à des personnes dans « Utilisateurs », pour une entité et des zones.')}</p>
        </div>
        {!editing && (
          <Button onClick={() => setEditing(blank())}>
            <Plus className="size-4" /> {t('Nouveau rôle')}
          </Button>
        )}
      </div>
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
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
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((r) => (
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
                        name: `${r.key ? r.name : r.name} (${t('copie')})`,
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
          ))}
        </div>
      )}
    </div>
  );
}

