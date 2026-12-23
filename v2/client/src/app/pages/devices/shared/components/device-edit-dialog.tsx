import { DeviceFormFields } from '@/app/pages/devices/shared/components/device-form-fields';
import { useDeviceEdit } from '@/app/pages/devices/shared/hooks/use-device-edit';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';

export function DeviceEditDialog() {
  const { form, isOpen, isUpdating, templates, spots, isTemplateChanged, submit, closeDialog } =
    useDeviceEdit();

  const {
    handleSubmit,
    formState: { errors },
  } = form;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isUpdating && closeDialog()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit machine</DialogTitle>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(submit)(event)} className="space-y-4" noValidate>
          <DeviceFormFields form={form} templates={templates} spots={spots} disabled={isUpdating} />

          {isTemplateChanged && (
            <p className="text-muted-foreground rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
              The machine will start reporting the new template&apos;s readings. Readings already recorded are
              kept.
            </p>
          )}

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isUpdating} onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit" loading={isUpdating} loadingText="Saving…">
              Save machine
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
