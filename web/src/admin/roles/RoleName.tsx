/**
 * Nom d'un rôle : nom international (Super Admin, Publisher…) pour les rôles
 * système, avec leur libellé dans la langue de l'interface ; nom choisi pour
 * les rôles personnalisés.
 */
import { SYSTEM_ROLES, type SystemRoleKey } from '@baladna/shared';
import { useT } from '../i18n';

export function RoleName({ role, compact = false }: { role: { key: string | null; name: string }; compact?: boolean }) {
  const { t } = useT();
  const system = role.key && role.key in SYSTEM_ROLES ? SYSTEM_ROLES[role.key as SystemRoleKey] : null;
  if (!system) return <>{role.name}</>;
  return (
    <>
      <span className="font-semibold">{role.name}</span>
      {!compact && <span className="ms-1.5 font-normal text-slate-500">({t(system.label)})</span>}
    </>
  );
}
