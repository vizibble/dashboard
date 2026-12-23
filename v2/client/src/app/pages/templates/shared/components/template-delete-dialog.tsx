import { pluralise } from '@/app/shared/utils/pluralise';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';
import { useDeleteTemplate } from '@/app/pages/templates/shared/hooks/use-template-mutations';
import { useFetchTemplates } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Confirms template deletion. Opened by ?action=delete&id=... in the URL. */
export function TemplateDeleteDialog() {
  const navigate = useNavigate();

  const { templateId: activeTemplateId } = useParams();

  const { organisation } = useOrganisationContext();

  const { action, targetId, closeDialog } = useTemplateActions();

  const { data: templates = [] } = useFetchTemplates(organisation.id);

  const { mutateAsync: deleteTemplate, isPending: isDeleting } = useDeleteTemplate(organisation.id);

  const isOpen = action === 'delete' && Boolean(targetId);

  const template = isOpen ? templates.find((item) => item.id === targetId) : undefined;

  const isInUse = (template?.device_count ?? 0) > 0;

  const handleDelete = async () => {
    if (!template || isInUse) {
      return;
    }

    try {
      await deleteTemplate(template.id);

      closeDialog();

      toast({
        variant: 'success',
        title: 'Template deleted',
        description: `"${template.name}" has been deleted.`,
      });

      if (activeTemplateId === template.id) {
        void navigate('/templates', { replace: true });
      }
    } catch (error) {
      toast({
        variant: 'destructive',
        title: "Couldn't delete template",
        description: getErrorMessage(error),
      });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(template)}
      onClose={closeDialog}
      onConfirm={() => void handleDelete()}
      title={`Delete ${template?.name ?? 'template'}?`}
      description={template ? `"${template.name}" will be permanently deleted.` : ''}
      confirmDisabled={isInUse}
      confirmLabel="Delete template"
      destructive
      isPending={isDeleting}
    >
      {template && isInUse && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive rounded-lg border p-3.5 text-xs"
        >
          {pluralise(template.device_count, 'machine uses', 'machines use')} this template. Move them to
          another template or delete them first.{' '}
          <Link to="/devices" className="underline underline-offset-4">
            View machines
          </Link>
        </p>
      )}
    </ConfirmDialog>
  );
}
