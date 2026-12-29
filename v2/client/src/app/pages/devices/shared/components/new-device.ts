import type { Creatable } from '@/app/pages/(organisation)/shared/types';
import { DeviceCreateDialog } from '@/app/pages/devices/shared/components/device-create-dialog';

export const NEW_DEVICE: Creatable = {
  noun: 'device',
  permission: { device: ['create'] },
  Dialog: DeviceCreateDialog,
};
