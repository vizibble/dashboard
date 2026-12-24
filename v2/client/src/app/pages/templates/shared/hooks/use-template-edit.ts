import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';
import { useUpdateTemplate } from '@/app/pages/templates/shared/hooks/use-template-mutations';
import { useFetchTemplates } from '@/app/pages/templates/shared/hooks/use-template-queries';
import {
  emptyTemplateDetails,
  templateDetailsSchema,
  toTemplateDetails,
  type TemplateDetailsValues,
} from '@/app/pages/templates/shared/lib/template-form';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Edit-template dialog form and submission for the template chosen in the page actions. */
export function useTemplateEdit() {
  const { organisation } = useOrganisationContext();

  const { action, targetId, closeDialog } = useTemplateActions();

  const { data: templates = [] } = useFetchTemplates(organisation.id);

  const { mutateAsync: update, isPending: isUpdating } = useUpdateTemplate(organisation.id);

  const template = action === 'edit' && targetId ? templates.find((item) => item.id === targetId) : undefined;

  const isOpen = Boolean(template);

  const formValues = useMemo<TemplateDetailsValues>(
    () =>
      isOpen
        ? { name: template?.name ?? '', description: template?.description ?? '' }
        : emptyTemplateDetails,
    [isOpen, template?.name, template?.description],
  );

  const form = useForm<TemplateDetailsValues>({
    resolver: zodResolver(templateDetailsSchema),
    values: formValues,
  });

  const { setError } = form;

  const submit = async (values: TemplateDetailsValues) => {
    if (!template) {
      return;
    }

    try {
      await update({
        templateId: template.id,
        values: toTemplateDetails(values),
      });

      closeDialog();
      toast({ variant: 'success', title: 'Template saved' });
    } catch (cause: unknown) {
      setError('root', {
        message: getErrorMessage(cause, "Couldn't save template."),
      });
    }
  };

  return {
    form,
    isOpen,
    isUpdating,
    template,
    submit,
    closeDialog,
  };
}
