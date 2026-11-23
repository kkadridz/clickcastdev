/**
 * Boutons d'enregistrement d'un contenu (annonce ou vidéo), selon le rôle :
 *  - Administrateur / Validateur : « Publier » (diffusion immédiate) ou « Brouillon » ;
 *  - Éditeur RH : « Soumettre à validation » ou « Brouillon ».
 */
import { Send, Trash2, UploadCloud } from 'lucide-react';
import { canPublish, type ContentDto, type SaveAction } from '@baladna/shared';
import { useUser } from './auth';
import { useT } from './i18n';
import { Alert, Button, Card } from './ui';

export function PublishActions({
  original,
  saving,
  onSave,
  onDelete,
  disabled,
}: {
  /** Contenu existant (modification) ; null pour une création. */
  original: ContentDto | null;
  saving: SaveAction | 'DELETE' | null;
  onSave: (action: SaveAction) => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const user = useUser();
  const { t } = useT();
  const publisher = canPublish(user.role);
  const editingLive = original?.status === 'APPROVED';
  const busy = !!saving || disabled;

  return (
    <Card>
      <div className="space-y-3">
        {editingLive && !publisher && (
          <Alert kind="info">{t('Ce contenu est diffusé. Après modification, il devra être validé à nouveau et sera retiré des écrans en attendant.')}</Alert>
        )}
        {publisher ? (
          <Button className="w-full py-2.5" loading={saving === 'PUBLISH'} disabled={busy} onClick={() => onSave('PUBLISH')}>
            <UploadCloud className="size-4" /> {editingLive ? t('Enregistrer et diffuser') : t('Publier sur les écrans')}
          </Button>
        ) : (
          <Button className="w-full py-2.5" loading={saving === 'SUBMIT'} disabled={busy} onClick={() => onSave('SUBMIT')}>
            <Send className="size-4 rtl:-scale-x-100" /> {t('Soumettre à validation')}
          </Button>
        )}
        <Button variant="secondary" className="w-full" loading={saving === 'DRAFT'} disabled={busy} onClick={() => onSave('DRAFT')}>
          {t('Enregistrer comme brouillon')}
        </Button>
        {original && (publisher || original.status !== 'APPROVED') && (
          <Button variant="danger" className="w-full" loading={saving === 'DELETE'} disabled={!!saving} onClick={onDelete}>
            <Trash2 className="size-4" /> {t('Supprimer')}
          </Button>
        )}
      </div>
    </Card>
  );
}
