import { Controller, type UseFormReturn } from 'react-hook-form';

import { LinkField } from '@/app/pages/(organisation)/shared/components/create-here';
import type { DeviceFormValues } from '@/app/pages/devices/shared/lib/device-form';
import { NEW_SPOT } from '@/app/pages/locations/shared/components/new-location';
import { NEW_TEMPLATE } from '@/app/pages/templates/shared/components/new-template';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { namedOptions } from '@/app/shared/utils/named-options';

type Option = { id: string; label: string };

type DeviceFormFieldsProps = {
  form: UseFormReturn<DeviceFormValues>;
  templates: { id: string; name: string }[];
  spots: Option[];
  disabled: boolean;
};

/** Name, template and location fields shared by the add and edit device dialogs. */
export function DeviceFormFields({ form, templates, spots, disabled }: DeviceFormFieldsProps) {
  const {
    register,
    control,
    formState: { errors },
  } = form;

  return (
    <>
      <Field>
        <FieldLabel htmlFor="device-name" required>
          Device name
        </FieldLabel>
        <Input
          id="device-name"
          placeholder="e.g. Knitting machine 07"
          maxLength={160}
          disabled={disabled}
          aria-invalid={Boolean(errors.name)}
          {...register('name')}
        />
        <FieldError>{errors.name?.message}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor="device-template" required>
          Template
        </FieldLabel>
        <Controller
          name="template_id"
          control={control}
          render={({ field }) => (
            <LinkField
              id="device-template"
              kind={NEW_TEMPLATE}
              options={namedOptions(templates)}
              invalid={Boolean(errors.template_id)}
              value={field.value}
              onChange={field.onChange}
              disabled={disabled}
              ref={field.ref}
            />
          )}
        />
        <FieldError>{errors.template_id?.message}</FieldError>
      </Field>

      <Field>
        <FieldLabel htmlFor="device-location" required>
          Location
        </FieldLabel>
        <Controller
          name="location_id"
          control={control}
          render={({ field }) => (
            <LinkField
              id="device-location"
              kind={NEW_SPOT}
              options={spots}
              invalid={Boolean(errors.location_id)}
              value={field.value}
              onChange={field.onChange}
              disabled={disabled}
              ref={field.ref}
            />
          )}
        />
        <FieldError>{errors.location_id?.message}</FieldError>
      </Field>
    </>
  );
}
