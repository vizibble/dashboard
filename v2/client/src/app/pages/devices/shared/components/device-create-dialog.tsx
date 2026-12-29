import { DeviceFormFields } from '@/app/pages/devices/shared/components/device-form-fields';
import { DeviceKeyPanel } from '@/app/pages/devices/shared/components/device-key-panel';
import { type DeviceCreateProps, useDeviceCreate } from '@/app/pages/devices/shared/hooks/use-device-create';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';

export function DeviceCreateDialog(props: DeviceCreateProps) {
  const { form, isOpen, isCreating, templates, spots, submit, handleClose, createdKey, finish } =
    useDeviceCreate(props);

  const {
    handleSubmit,
    formState: { errors },
  } = form;

  return (
    <Dialog
      open={isOpen}
      // The key is shown once, so only its own button closes it.
      onOpenChange={(open) => !open && !isCreating && !createdKey && handleClose()}
    >
      <DialogContent
        showClose={!createdKey}
        onEscapeKeyDown={(event) => createdKey && event.preventDefault()}
      >
        {createdKey ? (
          <DeviceKeyPanel deviceKey={createdKey} onDone={finish} />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Add device</DialogTitle>
            </DialogHeader>
            <form onSubmit={(event) => void handleSubmit(submit)(event)} className="space-y-4" noValidate>
              <DeviceFormFields form={form} templates={templates} spots={spots} disabled={isCreating} />

              <FieldError>{errors.root?.message}</FieldError>

              <DialogFooter>
                <Button type="button" variant="ghost" disabled={isCreating} onClick={handleClose}>
                  Cancel
                </Button>
                <Button type="submit" loading={isCreating} loadingText="Adding…">
                  Add device
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
