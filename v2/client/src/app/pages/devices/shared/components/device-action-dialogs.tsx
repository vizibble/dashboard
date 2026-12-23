import { useNavigate, useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useDeleteDevice } from '@/app/pages/devices/shared/hooks/use-device-mutations';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** ?action=delete&id=… */
export function DeviceDeleteDialog() {
  const navigate = useNavigate();

  const { deviceId: activeDeviceId } = useParams();

  const { organisation } = useOrganisationContext();

  const { action, targetId, closeDialog } = useDeviceActions();

  const { data: devices = [] } = useFetchDevices(organisation.id);

  const { mutateAsync, isPending: isDeleting } = useDeleteDevice(organisation.id);

  const device = action === 'delete' && targetId ? devices.find((item) => item.id === targetId) : undefined;

  const handleDelete = async () => {
    if (!device) {
      return;
    }
    try {
      await mutateAsync(device.id);
      closeDialog();
      toast({
        variant: 'success',
        title: 'Machine deleted',
        description: `"${device.name}" has been deleted.`,
      });
      if (activeDeviceId === device.id) {
        void navigate('/devices', { replace: true });
      }
    } catch (cause: unknown) {
      toast({
        variant: 'destructive',
        title: "Couldn't delete machine",
        description: getErrorMessage(cause),
      });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(device)}
      onClose={closeDialog}
      onConfirm={() => void handleDelete()}
      title="Delete machine?"
      description={`"${device?.name}" will be removed and its key stops working at once. Readings already stored are kept.`}
      confirmLabel="Delete machine"
      destructive
      isPending={isDeleting}
    />
  );
}
