import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { CreateDialogProps } from '@/app/pages/(organisation)/shared/types';
import { useCreateTemplate } from '@/app/pages/templates/shared/hooks/use-template-mutations';
import {
  emptyTemplateDetails,
  templateDetailsSchema,
  toTemplateDetails,
  type TemplateDetailsValues,
} from '@/app/pages/templates/shared/lib/template-form';
import type { TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Create-template workflow: the details step, the parameters step and submission. */
export function useTemplateCreate({ open: isOpen, initialName = '', onClose, onCreated }: CreateDialogProps) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: create, isPending: isCreating } = useCreateTemplate(organisation.id);

  const [step, setStep] = useState<'details' | 'parameters'>('details');

  const [parameters, setParameters] = useState<TemplateParameterInput[]>([]);

  const [pendingDetails, setPendingDetails] = useState(emptyTemplateDetails);

  const [wasOpen, setWasOpen] = useState(isOpen);

  // Start from scratch each time the dialog closes.
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (!isOpen) {
      setStep('details');
      setParameters([]);
      setPendingDetails(emptyTemplateDetails);
    }
  }

  const form = useForm<TemplateDetailsValues>({
    resolver: zodResolver(templateDetailsSchema),
    defaultValues: { ...emptyTemplateDetails, name: initialName },
  });

  const { setError, reset } = form;

  useEffect(() => {
    if (!isOpen) {
      reset(emptyTemplateDetails);
    }
  }, [isOpen, reset]);

  const submitDetails = (values: TemplateDetailsValues) => {
    setPendingDetails(values);
    setStep('parameters');
  };

  const createTemplate = async () => {
    try {
      const created = await create({ ...toTemplateDetails(pendingDetails), parameters });

      toast({
        variant: 'success',
        title: 'Template created',
        description: `"${created.name}" is ready for devices.`,
      });

      onClose();
      onCreated(created.id);
    } catch (cause: unknown) {
      setStep('details');
      setError('root', {
        message: getErrorMessage(cause, "Couldn't create template."),
      });
    }
  };

  return {
    form,
    isCreating,
    step,
    setStep,
    parameters,
    setParameters,
    pendingName: pendingDetails.name.trim(),
    submitDetails,
    createTemplate,
  };
}
