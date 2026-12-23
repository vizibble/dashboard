import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useDeviceFormOptions } from '@/app/pages/devices/shared/hooks/use-device-form-options';
import { useUpdateDevice } from '@/app/pages/devices/shared/hooks/use-device-mutations';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { getDeviceChanges } from '@/app/pages/devices/shared/lib/device-changes';
import {
  deviceFormSchema,
  emptyDeviceForm,
  type DeviceFormValues,
} from '@/app/pages/devices/shared/lib/device-form';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Edit-device dialog form. Only the fields that changed are sent. */
export function useDeviceEdit() {
  const { organisation } = useOrganisationContext();

  const { action, targetId, closeDialog } = useDeviceActions();

  const { data: devices = [] } = useFetchDevices(organisation.id);

  const { templates, spots } = useDeviceFormOptions();

  const { mutateAsync: update, isPending: isUpdating } = useUpdateDevice(organisation.id);

  const device = action === 'edit' && targetId ? devices.find((item) => item.id === targetId) : undefined;

  const isOpen = Boolean(device);

  const formValues = useMemo<DeviceFormValues>(() => {
    if (!device) {
      return emptyDeviceForm;
    }

    return {
      template_id: device.template_id,
      name: device.name,
      location_id: device.location_id,
    };
  }, [device]);

  const form = useForm<DeviceFormValues>({
    resolver: zodResolver(deviceFormSchema),
    values: formValues,
  });

  const watchTemplateId = useWatch({ control: form.control, name: 'template_id' });

  const isTemplateChanged = Boolean(device && watchTemplateId && watchTemplateId !== device.template_id);

  const submit = async (values: DeviceFormValues) => {
    if (!device) {
      return;
    }

    try {
      const changes = getDeviceChanges(device, values);

      if (Object.keys(changes).length > 0) {
        await update({ deviceId: device.id, values: changes });
      }
      closeDialog();
      toast({ variant: 'success', title: 'Machine updated' });
    } catch (cause: unknown) {
      form.setError('root', {
        message: getErrorMessage(cause, "Couldn't save machine."),
      });
    }
  };

  return {
    form,
    isOpen,
    isUpdating,
    device,
    templates,
    spots,
    isTemplateChanged,
    submit,
    closeDialog,
  };
}
