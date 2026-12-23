import { DeviceCreateDialog } from '@/app/pages/devices/shared/components/device-create-dialog';
import { DeviceDeleteDialog } from '@/app/pages/devices/shared/components/device-delete-dialog';
import { DeviceEditDialog } from '@/app/pages/devices/shared/components/device-edit-dialog';

export function DeviceDialogs() {
  return (
    <>
      <DeviceCreateDialog />
      <DeviceEditDialog />
      <DeviceDeleteDialog />
    </>
  );
}
