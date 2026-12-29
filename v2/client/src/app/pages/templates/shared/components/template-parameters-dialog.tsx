import { ParameterPicker } from '@/app/pages/templates/shared/components/parameter-picker';
import { useTemplateParametersEditor } from '@/app/pages/templates/shared/hooks/use-template-parameters-editor';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { pluralise } from '@/app/shared/utils/pluralise';

type TemplateParametersDialogProps = {
  /** The template to edit; undefined = closed. */
  templateId: string | undefined;
  onClose: () => void;
};

export function TemplateParametersDialog({ templateId, onClose }: TemplateParametersDialogProps) {
  const { template, parameters, setParameters, error, removedCount, isSaving, save } =
    useTemplateParametersEditor(templateId, onClose);

  const isLoading = !template;

  return (
    <Dialog
      open={templateId !== undefined}
      onOpenChange={(open) => {
        if (!open && !isSaving) {
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Edit fields</DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
            <Spinner />
            Loading fields…
          </div>
        ) : (
          <>
            <ParameterPicker value={parameters} onChange={setParameters} disabled={isSaving} />

            {removedCount > 0 && template.device_count > 0 && (
              <p className="text-muted-foreground rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
                Removing {pluralise(removedCount, 'field')} will stop associated devices from accepting those
                values. Past values will remain available.
              </p>
            )}
          </>
        )}

        <FieldError>{error}</FieldError>

        <DialogFooter>
          <Button type="button" variant="ghost" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>

          <Button
            type="button"
            disabled={isLoading || isSaving}
            loading={isSaving}
            loadingText="Saving…"
            onClick={() => void save()}
          >
            Save fields
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
