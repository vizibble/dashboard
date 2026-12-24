import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useRenameLocation } from '@/app/pages/locations/shared/hooks/use-location-mutations';
import type { LocationRenameValues } from '@/app/pages/locations/shared/types';
import { renameLocationSchema } from '@vizibble/shared/locations';

import { Button } from '@/app/shared/components/ui/button';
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

export function LocationRenameDialog() {
  const { organisation } = useOrganisationContext();

  const { action, location, closeDialog } = useLocationActions();

  const { isPending: isRenaming, mutateAsync } = useRenameLocation(organisation.id);

  const isOpen = action === 'rename' && Boolean(location);

  const formValues = useMemo<LocationRenameValues>(() => ({ name: location?.name ?? '' }), [location?.name]);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isDirty },
  } = useForm<LocationRenameValues>({
    resolver: zodResolver(renameLocationSchema),
    values: formValues,
  });

  const onSubmit = async (values: LocationRenameValues) => {
    if (!location) {
      return;
    }
    if (!isDirty) {
      closeDialog();

      return;
    }
    try {
      const updated = await mutateAsync({ locationId: location.id, values });

      closeDialog();
      toast({
        variant: 'success',
        title: 'Location renamed',
        description: `"${updated.name}" has been renamed successfully.`,
      });
    } catch (cause: unknown) {
      setError('root', { message: getErrorMessage(cause, "Couldn't rename location.") });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isRenaming && closeDialog()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename location</DialogTitle>
        </DialogHeader>
        <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-4" noValidate>
          <Field>
            <FieldLabel htmlFor="location-rename" required>
              Location name
            </FieldLabel>
            <Input
              id="location-rename"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the dialog exists for this one field.
              autoFocus
              maxLength={160}
              placeholder={
                location?.can_have_children ? 'e.g. Main Plant, Building A' : 'e.g. Assembly Line 2'
              }
              aria-invalid={Boolean(errors.name)}
              disabled={isRenaming}
              {...register('name')}
            />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>

          <FieldError>{errors.root?.message}</FieldError>

          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isRenaming} onClick={closeDialog}>
              Cancel
            </Button>
            <Button type="submit" loading={isRenaming} loadingText="Saving…">
              Rename location
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
