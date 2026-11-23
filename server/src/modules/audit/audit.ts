/**
 * Historique des actions : qui a fait quoi, quand, et dans quelle entité.
 * Une erreur d'écriture dans l'historique ne bloque jamais l'action elle-même.
 */
import type { Request } from 'express';
import { prisma } from '../../db';

export async function audit(
  req: Request,
  action: string,
  entityType: string,
  entityId: string | null,
  details?: Record<string, unknown>,
  userId: string | null = req.user?.id ?? null,
  /** Entité concernée (par défaut : l'entité courante de la requête). */
  organizationId: string | null = req.orgId ?? null,
) {
  try {
    await prisma.auditLog.create({
      data: {
        userId,
        organizationId,
        action,
        entityType,
        entityId,
        details: details ? JSON.stringify(details) : null,
        ipAddress: req.ip ?? null,
      },
    });
  } catch (err) {
    console.error('[historique] écriture impossible :', err);
  }
}
