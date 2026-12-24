import { DetailsStep } from '@/app/pages/templates/shared/components/template-create-details-step';
import { ParametersStep } from '@/app/pages/templates/shared/components/template-create-parameters-step';
import { useTemplateCreate } from '@/app/pages/templates/shared/hooks/use-template-create';
import { Dialog, DialogContent } from '@/app/shared/components/ui/dialog';
import { cn } from '@/app/shared/utils/cn';

export function TemplateCreateDialog() {
  const {
    isOpen,
    isCreating,
    step,
    form,
    parameters,
    pendingName,
    setParameters,
    setStep,
    submitDetails,
    createTemplate,
    closeDialog,
  } = useTemplateCreate();

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isCreating && closeDialog()}>
      <DialogContent
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] flex-col',
          step === 'parameters' && 'sm:h-144 sm:max-w-xl',
        )}
      >
        {step === 'details' ? (
          <DetailsStep form={form} onSubmit={submitDetails} onCancel={closeDialog} />
        ) : (
          <ParametersStep
            form={form}
            templateName={pendingName}
            parameters={parameters}
            onParametersChange={setParameters}
            isCreating={isCreating}
            onBack={() => {
              form.clearErrors('root');
              setStep('details');
            }}
            onCreate={() => void createTemplate()}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
