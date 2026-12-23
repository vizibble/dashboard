import { TemplateDetailsFields } from '@/app/pages/templates/shared/components/template-details-fields';
import { useTemplateEdit } from '@/app/pages/templates/shared/hooks/use-template-edit';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';

const DETAILS_FORM_ID = 'template-edit-details-form';

export function TemplateEditDialog() {
  const { form, isOpen, isUpdating, submit, closeDialog } = useTemplateEdit();

  const { handleSubmit } = form;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isUpdating && closeDialog()}>
      <DialogContent className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>Edit template</DialogTitle>
        </DialogHeader>

        <form
          id={DETAILS_FORM_ID}
          onSubmit={(event) => void handleSubmit(submit)(event)}
          className="space-y-4"
          noValidate
        >
          <TemplateDetailsFields form={form} disabled={isUpdating} />
        </form>

        <DialogFooter>
          <Button type="button" variant="ghost" disabled={isUpdating} onClick={closeDialog}>
            Cancel
          </Button>
          <Button type="submit" form={DETAILS_FORM_ID} loading={isUpdating} loadingText="Saving…">
            Save template
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
