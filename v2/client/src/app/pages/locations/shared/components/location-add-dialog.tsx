import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useCreateLocation } from '@/app/pages/locations/shared/hooks/use-location-mutations';
import type { LocationFormInput, LocationFormValues } from '@/app/pages/locations/shared/types';
import { createLocationSchema } from '@vizibble/shared/locations';

import { Button } from '@/app/shared/components/ui/button';
import { Checkbox } from '@/app/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export function LocationAddDialog() {
  const navigate = useNavigate();

  const { organisation } = useOrganisationContext();

  const { action, location: parent, closeDialog } = useLocationActions();

  const { isPending: isCreating, mutateAsync } = useCreateLocation(organisation.id);

  const isOpen = action === 'add-location';

  const parentId = parent?.id ?? null;

  const formValues = useMemo<LocationFormInput>(
    () => ({ name: '', parent_id: parentId, can_have_children: false }),
    [parentId],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<LocationFormInput, unknown, LocationFormValues>({
    resolver: zodResolver(createLocationSchema),
    values: formValues,
  });

  const handleClose = () => {
    reset(formValues);
    closeDialog();
  };

  const onSubmit = async (values: LocationFormValues) => {
    try {
      const created = await mutateAsync({ ...values, parent_id: parentId });

      handleClose();
      toast({
        variant: 'success',
        title: 'Location added',
        description: `"${created.name}" has been added.`,
      });
      void navigate(`/locations/${created.id}`);
    } catch (cause: unknown) {
      setError('root', { message: getErrorMessage(cause, "Couldn't create location.") });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isCreating && handleClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{parent ? `Add location inside ${parent.name}` : 'Add location'}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-4" noValidate>
          <Field>
            <FieldLabel htmlFor="location-name" required>
              Location name
            </FieldLabel>
            <Input
              id="location-name"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog exists for this one field.
              autoFocus
              maxLength={160}
              placeholder="e.g. Main Plant, Building A"
              aria-invalid={Boolean(errors.name)}
              disabled={isCreating}
              {...register('name')}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>
          <Field orientation="horizontal" className="items-center gap-3">
            <Controller
              name="can_have_children"
              control={control}
              render={({ field }) => (
                <Checkbox
                  id="location-can-have-children"
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  onBlur={field.onBlur}
                  ref={field.ref}
                  disabled={isCreating}
                />
              )}
            />
            <div className="min-w-0 space-y-1">
              <FieldLabel htmlFor="location-can-have-children" className="cursor-pointer font-medium">
                This location has smaller locations inside it
              </FieldLabel>
            </div>
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isCreating} onClick={handleClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isCreating} loadingText="Adding…">
              Add location
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
