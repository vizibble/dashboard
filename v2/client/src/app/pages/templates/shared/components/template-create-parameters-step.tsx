import { useCallback } from 'react';

import { ParameterPicker } from '@/app/pages/templates/shared/components/parameter-picker';
import type { useTemplateCreate } from '@/app/pages/templates/shared/hooks/use-template-create';
import { Button } from '@/app/shared/components/ui/button';
import { DialogFooter, DialogHeader, DialogTitle } from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';

export function ParametersStep({ create }: { create: ReturnType<typeof useTemplateCreate> }) {
  const {
    form,
    pendingName: templateName,
    parameters,
    setParameters,
    isCreating,
    setStep,
    createTemplate,
  } = create;

  const handleBack = () => {
    form.clearErrors('root');
    setStep('details');
  };

  const focusOnMount = useCallback((node: HTMLHeadingElement | null) => {
    node?.focus();
  }, []);

  return (
    <>
      <DialogHeader>
        <DialogTitle ref={focusOnMount} tabIndex={-1} className="truncate outline-none">
          What does a {templateName} send?
        </DialogTitle>
      </DialogHeader>

      <div className="-mx-1 min-h-0 flex-1 px-1 py-1">
        <ParameterPicker value={parameters} onChange={setParameters} disabled={isCreating} />
        <div role="alert" className="mt-2">
          <FieldError>{form.formState.errors.root?.message}</FieldError>
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="destructive" disabled={isCreating} onClick={handleBack}>
          Cancel
        </Button>
        <Button
          type="button"
          loading={isCreating}
          loadingText="Creating…"
          onClick={() => void createTemplate()}
        >
          Create template
        </Button>
      </DialogFooter>
    </>
  );
}
