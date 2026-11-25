/**
 * Pastilles d'affichage : type d'annonce, statut de validation, état de diffusion.
 */
import { ANNOUNCEMENT_TEMPLATES, CONTENT_STATUS_LABELS, type AnnouncementType, type ContentDto, type ContentStatus } from '@baladna/shared';
import { TYPE_ICONS } from '../../slides/parts';
import { useT } from '../i18n';
import { Badge } from '../ui';

export function TypeBadge({ type }: { type: AnnouncementType }) {
  const { t } = useT();
  const tpl = ANNOUNCEMENT_TEMPLATES[type];
  const Icon = TYPE_ICONS[type];
  return (
    <Badge style={{ background: `${tpl.color}18`, color: tpl.color }}>
      <Icon className="size-3.5" /> {t(tpl.label)}
    </Badge>
  );
}

const STATUS_STYLES: Record<ContentStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600',
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-emerald-100 text-emerald-800',
  REJECTED: 'bg-red-100 text-red-700',
  ARCHIVED: 'bg-slate-100 text-slate-500',
};

export function StatusBadge({ status }: { status: ContentStatus }) {
  const { t } = useT();
  return <Badge className={STATUS_STYLES[status]}>{t(CONTENT_STATUS_LABELS[status])}</Badge>;
}

/** Pour un contenu validé : est-il à l'écran maintenant, programmé ou terminé ? */
export function broadcastState(c: ContentDto, now = new Date()): 'live' | 'scheduled' | 'ended' | 'disabled' | null {
  if (!c.enabled) return 'disabled';
  if (c.status !== 'APPROVED') return null;
  if (new Date(c.startAt) > now) return 'scheduled';
  if (c.endAt && new Date(c.endAt) < now) return 'ended';
  return 'live';
}

export function BroadcastBadge({ content }: { content: ContentDto }) {
  const { t } = useT();
  const state = broadcastState(content);
  if (state === 'live')
    return (
      <Badge className="bg-emerald-600 text-white">
        <span className="size-1.5 animate-pulse rounded-full bg-white" /> {t('À l’écran')}
      </Badge>
    );
  if (state === 'disabled') return <Badge className="bg-amber-100 text-amber-800">{t('Affichage désactivé')}</Badge>;
  if (state === 'scheduled') return <Badge className="bg-sky-100 text-sky-800">{t('Programmée')}</Badge>;
  if (state === 'ended') return <Badge className="bg-slate-100 text-slate-500">{t('Terminée')}</Badge>;
  return null;
}
