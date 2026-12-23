import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useDeviceFormOptions } from '@/app/pages/devices/shared/hooks/use-device-form-options';
import { useCreateDevice } from '@/app/pages/devices/shared/hooks/use-device-mutations';
import {
  deviceFormSchema,
  emptyDeviceForm,
  type DeviceFormValues,
} from '@/app/pages/devices/shared/lib/device-form';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Add-device dialog form and submission. */
export function useDeviceCreate() {
  const navigate = useNavigate();

  const { organisation } = useOrganisationContext();

  const { action, targetId, closeDialog } = useDeviceActions();

  const [created, setCreated] = useState<{ id: string; key: string } | null>(null);

  const isOpen = action === 'create' || created !== null;

  const { templates, spots } = useDeviceFormOptions();

  const { mutateAsync: create, isPending: isCreating } = useCreateDevice(organisation.id);

  const form = useForm<DeviceFormValues>({
    resolver: zodResolver(deviceFormSchema),
    defaultValues: emptyDeviceForm,
  });

  const presetLocationId = isOpen ? targetId : null;

  useEffect(() => {
    if (presetLocationId && spots.some((spot) => spot.id === presetLocationId)) {
      form.setValue('location_id', presetLocationId);
    }
  }, [presetLocationId, spots, form]);

  const handleClose = () => {
    form.reset(emptyDeviceForm);
    closeDialog();
  };

  const finish = () => {
    const id = created?.id;

    setCreated(null);
    closeDialog();
    if (id) {
      void navigate(`/devices/${id}`);
    }
  };

  const submit = async (values: DeviceFormValues) => {
    try {
      const result = await create({ ...values, name: values.name.trim() });

      form.reset(emptyDeviceForm);
      setCreated({ id: result.id, key: result.device_key });
    } catch (cause: unknown) {
      form.setError('root', {
        message: getErrorMessage(cause, "Couldn't add the machine."),
      });
    }
  };

  return {
    form,
    isOpen,
    isCreating,
    templates,
    spots,
    submit,
    handleClose,
    createdKey: created?.key ?? null,
    finish,
    closeDialog,
  };
}
