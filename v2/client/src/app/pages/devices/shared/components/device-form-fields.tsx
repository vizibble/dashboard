import { Controller, type UseFormReturn } from 'react-hook-form';
import { Link } from 'react-router-dom';

import type { DeviceFormValues } from '@/app/pages/devices/shared/lib/device-form';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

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
          Machine name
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
            <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
              <SelectTrigger
                id="device-template"
                className="w-full"
                aria-invalid={Boolean(errors.template_id)}
                ref={field.ref}
              >
                <SelectValue placeholder="Select a template" />
              </SelectTrigger>
              <SelectContent>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {errors.template_id && <FieldError>{errors.template_id.message}</FieldError>}
      </Field>

      <Field>
        <FieldLabel htmlFor="device-location" required>
          Location
        </FieldLabel>
        <Controller
          name="location_id"
          control={control}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
              <SelectTrigger
                id="device-location"
                className="w-full"
                aria-invalid={Boolean(errors.location_id)}
                ref={field.ref}
              >
                <SelectValue placeholder="Choose a location" />
              </SelectTrigger>
              <SelectContent>
                {spots.map((spot) => (
                  <SelectItem key={spot.id} value={spot.id}>
                    {spot.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        {errors.location_id ? (
          <FieldError>{errors.location_id.message}</FieldError>
        ) : (
          spots.length === 0 && (
            <Link to="/locations" className="text-sm underline underline-offset-4">
              Add a location first
            </Link>
          )
        )}
      </Field>
    </>
  );
}
