import { Controller, type UseFormReturn } from 'react-hook-form';

import type { DashboardFormValues } from '@/app/pages/dashboards/shared/lib/dashboard-form';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Button } from '@/app/shared/components/ui/button';
import { DialogFooter } from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { Textarea } from '@/app/shared/components/ui/textarea';

type DashboardFormFieldsProps = {
  form: UseFormReturn<DashboardFormValues>;
  onSubmit: ReturnType<UseFormReturn<DashboardFormValues>['handleSubmit']>;
  isSaving: boolean;
  onClose: () => void;
  /** Editing an existing dashboard (shows description, "Save"). */
  isEditing: boolean;
};

export function DashboardFormFields({
  form,
  onSubmit,
  isSaving,
  onClose,
  isEditing,
}: DashboardFormFieldsProps) {
  const {
    register,
    control,
    formState: { errors },
  } = form;

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
      <Field>
        <FieldLabel htmlFor="dashboard-name" required>
          Name
        </FieldLabel>
        <Input
          id="dashboard-name"
          maxLength={160}
          placeholder="e.g. Line 2 overview"
          disabled={isSaving}
          aria-invalid={Boolean(errors.name)}
          {...register('name')}
        />
        <FieldError>{errors.name?.message}</FieldError>
      </Field>
      {isEditing && (
        <Field>
          <FieldLabel htmlFor="dashboard-description">Description</FieldLabel>
          <Textarea
            id="dashboard-description"
            maxLength={2000}
            rows={2}
            disabled={isSaving}
            {...register('description')}
          />
        </Field>
      )}
      <div className="space-y-2">
        <Controller
          name="shared"
          control={control}
          render={({ field }) => (
            <CheckboxField
              id="dashboard-shared"
              checked={field.value}
              onCheckedChange={field.onChange}
              disabled={isSaving}
            >
              Visible to everyone in the organisation
            </CheckboxField>
          )}
        />
        <Controller
          name="isDefault"
          control={control}
          render={({ field }) => (
            <CheckboxField
              id="dashboard-default"
              checked={field.value}
              onCheckedChange={field.onChange}
              disabled={isSaving}
            >
              Open this dashboard by default
            </CheckboxField>
          )}
        />
      </div>
      {errors.root?.message && <FieldError>{errors.root.message}</FieldError>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button type="submit" loading={isSaving} loadingText={isEditing ? 'Saving…' : 'Creating…'}>
          {isEditing ? 'Save dashboard' : 'Create dashboard'}
        </Button>
      </DialogFooter>
    </form>
  );
}
