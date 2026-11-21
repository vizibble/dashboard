import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useUrlDialog } from '@/app/shared/hooks/use-url-dialog';

const ACTIONS = ['create', 'edit', 'delete', 'rotate-key'] as const;

const ACTION_PERMISSION = {
  create: 'create',
  edit: 'update',
  delete: 'delete',
  'rotate-key': 'update',
} as const;

/** Device permissions and which device dialog is open. */
export function useDeviceActions() {
  const { can: hasPermission } = usePermissions();

  const can = {
    create: hasPermission({ device: ['create'] }),
    update: hasPermission({ device: ['update'] }),
    delete: hasPermission({ device: ['delete'] }),
  };

  // A dialog opened from a shared URL must not appear for members who can't act on it.
  const { action, targetId, open, close } = useUrlDialog(
    ACTIONS.filter((candidate) => can[ACTION_PERMISSION[candidate]]),
  );

  return {
    action,
    can,
    targetId,
    // For create, the id param pre-selects the spot the device goes into.
    openCreate: (locationId?: string) => open('create', locationId),
    openEdit: (deviceId: string) => open('edit', deviceId),
    openDelete: (deviceId: string) => open('delete', deviceId),
    openRotateKey: (deviceId: string) => open('rotate-key', deviceId),
    closeDialog: close,
  };
}
