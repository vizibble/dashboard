import { useNavigate } from 'react-router-dom';

import { DeviceCreateDialog } from '@/app/pages/devices/shared/components/device-create-dialog';
import { DeviceDeleteDialog } from '@/app/pages/devices/shared/components/device-delete-dialog';
import { DeviceEditDialog } from '@/app/pages/devices/shared/components/device-edit-dialog';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';

export function DeviceDialogs() {
  const navigate = useNavigate();

  const { action, targetId, closeDialog } = useDeviceActions();

  return (
    <>
      <DeviceCreateDialog
        open={action === 'create'}
        locationId={targetId}
        onClose={closeDialog}
        onCreated={(id) => void navigate(`/devices/${id}`)}
      />
      <DeviceEditDialog />
      <DeviceDeleteDialog />
    </>
  );
}
