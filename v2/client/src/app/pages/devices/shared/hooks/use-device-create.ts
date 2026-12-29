import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { CreateDialogProps } from '@/app/pages/(organisation)/shared/types';
import { useDeviceFormOptions } from '@/app/pages/devices/shared/hooks/use-device-form-options';
import { useCreateDevice } from '@/app/pages/devices/shared/hooks/use-device-mutations';
import {
  deviceFormSchema,
  emptyDeviceForm,
  type DeviceFormValues,
} from '@/app/pages/devices/shared/lib/device-form';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export type DeviceCreateProps = CreateDialogProps & {
  /** The spot it goes into, to start with. */
  locationId?: string | null;
  templateId?: string;
};

/** Add-device dialog form and submission. */
export function useDeviceCreate({
  open,
  initialName = '',
  locationId,
  templateId = '',
  onClose,
  onCreated,
}: DeviceCreateProps) {
  const { organisation } = useOrganisationContext();

  const [created, setCreated] = useState<{ id: string; key: string } | null>(null);

  const isOpen = open || created !== null;

  const { templates, spots } = useDeviceFormOptions();

  const { mutateAsync: create, isPending: isCreating } = useCreateDevice(organisation.id);

  const form = useForm<DeviceFormValues>({
    resolver: zodResolver(deviceFormSchema),
    defaultValues: { ...emptyDeviceForm, name: initialName, template_id: templateId },
  });

  const presetLocationId = isOpen ? locationId : null;

  useEffect(() => {
    if (presetLocationId && spots.some((spot) => spot.id === presetLocationId)) {
      form.setValue('location_id', presetLocationId);
    }
  }, [presetLocationId, spots, form]);

  const handleClose = () => {
    form.reset(emptyDeviceForm);
    onClose();
  };

  const finish = () => {
    const id = created?.id;

    setCreated(null);
    onClose();
    if (id) {
      onCreated(id);
    }
  };

  const submit = async (values: DeviceFormValues) => {
    try {
      const result = await create({ ...values, name: values.name.trim() });

      form.reset(emptyDeviceForm);
      setCreated({ id: result.id, key: result.device_key });
    } catch (cause: unknown) {
      form.setError('root', {
        message: getErrorMessage(cause, "Couldn't add the device."),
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
  };
}
