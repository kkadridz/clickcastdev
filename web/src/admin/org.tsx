/**
 * Entité courante du back-office (Baladna El Djazair, Baladna Qatar…).
 *
 * Toutes les pages travaillent dans l'entité choisie : la liste des annonces,
 * les écrans, les zones… Le choix est mémorisé dans le navigateur. Un
 * utilisateur qui n'a accès qu'à une entité ne voit pas de sélecteur.
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Building2 } from 'lucide-react';
import type { OrganizationDto, Permission } from '@baladna/shared';
import { api, setOrganizationHeader } from '../lib/api';
import { useAccess } from './auth';
import { useT } from './i18n';
import { Spinner } from './ui';

const STORAGE_KEY = 'baladna.admin.org';

interface OrgState {
  org: OrganizationDto;
  orgs: OrganizationDto[];
  setOrg: (id: string) => void;
  reload: () => Promise<void>;
  /** Raccourci : privilège dans l'entité courante. */
  can: (perm: Permission) => boolean;
}

const OrgContext = createContext<OrgState | null>(null);

function saved(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function OrgProvider({ children }: { children: ReactNode }) {
  const access = useAccess();
  const { t } = useT();
  const [orgs, setOrgs] = useState<OrganizationDto[] | null>(null);
  const [orgId, setOrgId] = useState<string | null>(saved);

  const reload = useCallback(async () => {
    setOrgs(await api<OrganizationDto[]>('/organizations').catch(() => []));
  }, []);
  useEffect(() => void reload(), [reload]);

  const active = orgs?.filter((o) => o.active || access.canGlobally('organizations.manage')) ?? [];
  const org = active.find((o) => o.id === orgId) ?? active[0];

  // L'en-tête est réglé AVANT l'affichage des pages (elles chargent leurs données au montage).
  if (org) setOrganizationHeader(org.id);

  const setOrg = useCallback((id: string) => {
    setOrgId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // stockage indisponible
    }
  }, []);

  if (orgs === null) return <Spinner />;
  if (!org) {
    return (
      <div className="flex min-h-screen items-center justify-center p-8 text-center text-slate-600">
        {t('Aucune entité ne vous est attribuée. Demandez à un administrateur de vous donner un rôle.')}
      </div>
    );
  }
  return (
    <OrgContext.Provider value={{ org, orgs: active, setOrg, reload, can: (perm) => access.can(perm, org.id) }}>
      {children}
    </OrgContext.Provider>
  );
}

export function useOrg(): OrgState {
  const ctx = useContext(OrgContext);
  if (!ctx) throw new Error('useOrg doit être utilisé dans <OrgProvider>');
  return ctx;
}

/** Sélecteur d'entité (barre du haut) : affiché seulement s'il y a un choix. */
export function OrgSwitcher() {
  const { org, orgs, setOrg } = useOrg();
  const { t } = useT();
  if (orgs.length < 2) {
    return (
      <span className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <Building2 className="size-4 text-brand" /> {org.name}
      </span>
    );
  }
  return (
    <label className="flex items-center gap-2 text-sm">
      <Building2 className="size-4 text-brand" />
      <span className="sr-only">{t('Entité')}</span>
      <select
        value={org.id}
        onChange={(e) => setOrg(e.target.value)}
        aria-label={t('Entité')}
        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold text-slate-800 focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
      >
        {orgs.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
            {!o.active ? ` (${t('inactive')})` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
