import { useCallback } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import { ParameterPicker } from '@/app/pages/templates/shared/components/parameter-picker';
import type { TemplateDetailsValues } from '@/app/pages/templates/shared/lib/template-form';
import type { TemplateParameterInput } from '@/app/pages/templates/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import { DialogFooter, DialogHeader, DialogTitle } from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';

type ParametersStepProps = {
  form: UseFormReturn<TemplateDetailsValues>;
  templateName: string;
  parameters: TemplateParameterInput[];
  onParametersChange: (parameters: TemplateParameterInput[]) => void;
  isCreating: boolean;
  onBack: () => void;
  onCreate: () => void;
};

export function ParametersStep({
  form,
  templateName,
  parameters,
  onParametersChange,
  isCreating,
  onBack,
  onCreate,
}: ParametersStepProps) {
  const focusOnMount = useCallback((node: HTMLHeadingElement | null) => {
    node?.focus();
  }, []);

  return (
    <>
      <DialogHeader>
        <DialogTitle ref={focusOnMount} tabIndex={-1} className="truncate outline-none">
          What do you want to track on {templateName}?
        </DialogTitle>
      </DialogHeader>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto p-1">
        <ParameterPicker value={parameters} onChange={onParametersChange} disabled={isCreating} />
        <div role="alert" className="mt-2">
          <FieldError>{form.formState.errors.root?.message}</FieldError>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" disabled={isCreating} onClick={onBack}>
          Back
        </Button>
        <Button type="button" loading={isCreating} loadingText="Creating…" onClick={onCreate}>
          Create template
        </Button>
      </DialogFooter>
    </>
  );
}
