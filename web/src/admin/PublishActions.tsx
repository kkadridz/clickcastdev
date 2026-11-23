/**
 * Boutons d'enregistrement d'un contenu (annonce ou vidéo), selon les droits :
 *  - « Publier » (diffusion immédiate) si l'utilisateur peut publier sans validation ;
 *  - sinon « Soumettre à validation » ;
 *  - « Brouillon » et « Supprimer » selon les droits.
 * Sans droit de modification, le contenu est affiché en lecture seule.
 */
import { Eye, Send, Trash2, UploadCloud } from 'lucide-react';
import type { ContentDto, SaveAction } from '@baladna/shared';
import { useT } from './i18n';
import { Alert, Button, Card } from './ui';

export interface Rights {
  edit: boolean;
  publish: boolean;
  delete: boolean;
}

export function PublishActions({
  original,
  rights,
  saving,
  onSave,
  onDelete,
  disabled,
}: {
  /** Contenu existant (modification) ; null pour une création. */
  original: ContentDto | null;
  rights: Rights;
  saving: SaveAction | 'DELETE' | null;
  onSave: (action: SaveAction) => void;
  onDelete: () => void;
  disabled?: boolean;
}) {
  const { t } = useT();
  const editingLive = original?.status === 'APPROVED';
  const busy = !!saving || disabled;

  if (!rights.edit && !rights.publish) {
    return (
      <Card>
        <Alert kind="info">
          <span className="flex items-center gap-2">
            <Eye className="size-4" /> {t('Lecture seule : vous n’avez pas les droits pour modifier ce contenu.')}
          </span>
        </Alert>
      </Card>
    );
  }

  return (
    <Card>
      <div className="space-y-3">
        {editingLive && !rights.publish && (
          <Alert kind="info">{t('Ce contenu est diffusé. Après modification, il devra être validé à nouveau et sera retiré des écrans en attendant.')}</Alert>
        )}
        {rights.publish ? (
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
        {original && rights.delete && (
          <Button variant="danger" className="w-full" loading={saving === 'DELETE'} disabled={!!saving} onClick={onDelete}>
            <Trash2 className="size-4" /> {t('Supprimer')}
          </Button>
        )}
      </div>
    </Card>
  );
}
