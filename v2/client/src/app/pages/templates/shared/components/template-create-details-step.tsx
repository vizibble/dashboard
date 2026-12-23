import { ArrowRightIcon } from '@phosphor-icons/react';
import type { UseFormReturn } from 'react-hook-form';

import { TemplateDetailsFields } from '@/app/pages/templates/shared/components/template-details-fields';
import type { TemplateDetailsValues } from '@/app/pages/templates/shared/lib/template-form';
import { Button } from '@/app/shared/components/ui/button';
import { DialogFooter, DialogHeader, DialogTitle } from '@/app/shared/components/ui/dialog';

const DETAILS_FORM_ID = 'template-create-details-form';

type DetailsStepProps = {
  form: UseFormReturn<TemplateDetailsValues>;
  onSubmit: (values: TemplateDetailsValues) => void;
  onCancel: () => void;
};

export function DetailsStep({ form, onSubmit, onCancel }: DetailsStepProps) {
  const {
    handleSubmit,
    formState: { isSubmitting },
  } = form;

  return (
    <>
      <DialogHeader>
        <DialogTitle>New template</DialogTitle>
      </DialogHeader>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto p-1">
        <form
          id={DETAILS_FORM_ID}
          onSubmit={(event) => void handleSubmit(onSubmit)(event)}
          className="space-y-4"
          noValidate
        >
          <TemplateDetailsFields form={form} disabled={isSubmitting} />
        </form>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" form={DETAILS_FORM_ID} loading={isSubmitting}>
          Next
          <ArrowRightIcon aria-hidden="true" />
        </Button>
      </DialogFooter>
    </>
  );
}
