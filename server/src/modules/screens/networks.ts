/**
 * Adresses IP autorisées pour l'appairage des écrans.
 *
 * Seul un appareil dont l'adresse IP figure dans la liste (adresse exacte ou
 * plage CIDR, IPv4 ou IPv6) peut demander un code d'appairage. Les écrans déjà
 * associés ne sont pas concernés.
 *  - En local : 127.0.0.1 et ::1 (ce PC).
 *  - Dans le cloud : les adresses IP publiques des sites (usine, bureaux…).
 *
 *  GET    /api/screen-networks        liste + tentatives refusées récentes
 *  POST   /api/screen-networks        ajout
 *  DELETE /api/screen-networks/:id    suppression
 *
 * Gestion réservée aux personnes qui gèrent les écrans de TOUTES les entités
 * (privilège « screens.manage » global : Super Admin, Admin groupe).
 */
import { BlockList, isIP } from 'node:net';
import { Router, type Request } from 'express';
import { allowedNetworkSchema, fieldErrors, type AllowedNetworksDto } from '@baladna/shared';
import { prisma } from '../../db';
import { cleanIp } from '../../lib/ip';
import { forbidden } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

// --- Vérification ----------------------------------------------------------------------

/** Analyse « 192.168.1.20 » ou « 41.200.10.0/24 ». Renvoie null si invalide. */
export function parseNetwork(value: string): { address: string; prefix: number | null; family: 'ipv4' | 'ipv6' } | null {
  const [address = '', prefixText, extra] = value.trim().split('/');
  if (extra !== undefined) return null;
  const version = isIP(address);
  if (!version) return null;
  const family = version === 4 ? 'ipv4' : 'ipv6';
  if (prefixText === undefined) return { address, prefix: null, family };
  if (!/^\d{1,3}$/.test(prefixText)) return null;
  const prefix = Number(prefixText);
  if (prefix > (version === 4 ? 32 : 128)) return null;
  return { address, prefix, family };
}

let cache: BlockList | null = null;
let cacheEmpty = true;

async function blockList(): Promise<BlockList> {
  if (cache) return cache;
  const list = new BlockList();
  const rows = await prisma.allowedScreenNetwork.findMany();
  for (const r of rows) {
    const n = parseNetwork(r.value);
    if (!n) continue;
    if (n.prefix === null) list.addAddress(n.address, n.family);
    else list.addSubnet(n.address, n.prefix, n.family);
  }
  cache = list;
  cacheEmpty = rows.length === 0;
  return list;
}
const invalidate = () => {
  cache = null;
};

/** L'adresse IP de cet appareil est-elle autorisée à demander l'appairage ? */
export async function isScreenIpAllowed(ip: string | null): Promise<boolean> {
  if (!ip) return false;
  const list = await blockList();
  if (cacheEmpty) return false;
  const family = isIP(ip) === 6 ? 'ipv6' : 'ipv4';
  return list.check(ip, family);
}

// --- Tentatives refusées (en mémoire, pour aider l'administrateur) ----------------------
const MAX_REFUSED = 20;
const refused: Array<{ ip: string; at: string; count: number }> = [];

export function recordRefused(ip: string | null) {
  if (!ip) return;
  const existing = refused.find((r) => r.ip === ip);
  if (existing) {
    existing.at = new Date().toISOString();
    existing.count++;
  } else {
    refused.unshift({ ip, at: new Date().toISOString(), count: 1 });
    refused.length = Math.min(refused.length, MAX_REFUSED);
  }
  refused.sort((a, b) => b.at.localeCompare(a.at));
}

// --- Gestion de la liste ------------------------------------------------------------------
export const screenNetworksRouter = Router();
screenNetworksRouter.use(requireAuth);

const canManage = (req: Request) => req.access!.canGlobally('screens.networks');

async function listDto(req: Request): Promise<AllowedNetworksDto> {
  const rows = await prisma.allowedScreenNetwork.findMany({ orderBy: { createdAt: 'asc' } });
  return {
    items: rows.map((r) => ({ id: r.id, value: r.value, label: r.label, createdAt: r.createdAt.toISOString() })),
    refused: refused.filter((r) => !rows.some((row) => row.value === r.ip)),
    yourIp: cleanIp(req.ip),
  };
}

screenNetworksRouter.get('/', async (req, res) => {
  if (!canManage(req)) return forbidden(res);
  res.json(await listDto(req));
});

screenNetworksRouter.post('/', async (req, res) => {
  if (!canManage(req)) return forbidden(res);
  const parsed = allowedNetworkSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const network = parseNetwork(parsed.data.value);
  if (!network) {
    res.status(400).json({
      error: 'Adresse IP ou plage invalide (ex. 41.200.10.25 ou 41.200.10.0/24)',
      fields: { value: 'Adresse IP ou plage invalide (ex. 41.200.10.25 ou 41.200.10.0/24)' },
    });
    return;
  }
  const value = network.prefix === null ? network.address : `${network.address}/${network.prefix}`;
  if (await prisma.allowedScreenNetwork.findUnique({ where: { value } })) {
    res.status(409).json({ error: 'Cette adresse est déjà dans la liste', fields: { value: 'Cette adresse est déjà dans la liste' } });
    return;
  }
  const row = await prisma.allowedScreenNetwork.create({ data: { value, label: parsed.data.label, createdById: req.user!.id } });
  invalidate();
  await audit(req, 'CREATE', 'AllowedScreenNetwork', row.id, { value, label: row.label }, undefined, null);
  res.status(201).json(await listDto(req));
});

screenNetworksRouter.delete('/:id', async (req, res) => {
  if (!canManage(req)) return forbidden(res);
  const row = await prisma.allowedScreenNetwork.findUnique({ where: { id: String(req.params.id) } });
  if (!row) {
    res.status(404).json({ error: 'Adresse introuvable' });
    return;
  }
  await prisma.allowedScreenNetwork.delete({ where: { id: row.id } });
  invalidate();
  await audit(req, 'DELETE', 'AllowedScreenNetwork', row.id, { value: row.value, label: row.label }, undefined, null);
  res.json(await listDto(req));
});
