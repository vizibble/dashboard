import type { UseFormReturn } from 'react-hook-form';

import type { TemplateDetailsValues } from '@/app/pages/templates/shared/lib/template-form';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { Textarea } from '@/app/shared/components/ui/textarea';

/** Name, description and form error shared by the create and edit template dialogs. */
export function TemplateDetailsFields({
  form,
  disabled,
}: {
  form: UseFormReturn<TemplateDetailsValues>;
  disabled: boolean;
}) {
  const {
    register,
    formState: { errors },
  } = form;

  return (
    <>
      <Field>
        <FieldLabel htmlFor="template-name" required>
          Name
        </FieldLabel>
        <Input
          id="template-name"
          // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog opens for this one field.
          autoFocus
          placeholder="e.g. Knitting machine, Cold room sensor"
          maxLength={160}
          disabled={disabled}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'template-name-error' : undefined}
          {...register('name')}
        />
        <div id="template-name-error" role="alert">
          <FieldError>{errors.name?.message}</FieldError>
        </div>
      </Field>

      <Field>
        <FieldLabel htmlFor="template-description">Description</FieldLabel>
        <Textarea
          id="template-description"
          rows={3}
          maxLength={2000}
          disabled={disabled}
          {...register('description')}
        />
      </Field>

      <div role="alert">
        <FieldError>{errors.root?.message}</FieldError>
      </div>
    </>
  );
}
