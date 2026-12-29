import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { CreateDialogProps } from '@/app/pages/(organisation)/shared/types';
import { useCreateLocation } from '@/app/pages/locations/shared/hooks/use-location-mutations';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { toLocationOptions } from '@/app/pages/locations/shared/lib/location-options';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const TOP_LEVEL = 'top';

type LocationCreateDialogProps = CreateDialogProps & {
  /** The location it goes inside, to start with. */
  parentId?: string | null;
  /** It is for a device, so it can't be one that only holds other locations. */
  holdsDevices?: boolean;
};

export function LocationCreateDialog({
  open: isOpen,
  initialName = '',
  parentId = null,
  holdsDevices = false,
  onClose,
  onCreated,
}: LocationCreateDialogProps) {
  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const parents = toLocationOptions(
    locations.filter((location) => location.can_have_children),
    new Map(locations.map((location) => [location.id, location])),
    { showType: false },
  );

  const { isPending: isCreating, mutateAsync } = useCreateLocation(organisation.id);

  const formValues = useMemo<LocationFormInput>(
    () => ({ name: initialName, parent_id: parentId, can_have_children: false }),
    [initialName, parentId],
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
    onClose();
  };

  const onSubmit = async (values: LocationFormValues) => {
    try {
      const created = await mutateAsync(values);

      handleClose();
      toast({
        variant: 'success',
        title: 'Location added',
        description: `"${created.name}" has been added.`,
      });
      onCreated(created.id);
    } catch (cause: unknown) {
      setError('root', { message: getErrorMessage(cause, "Couldn't create location.") });
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !isCreating && handleClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add location</DialogTitle>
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
          {parents.length > 0 && (
            <Field>
              <FieldLabel htmlFor="location-parent">Inside</FieldLabel>
              <Controller
                name="parent_id"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value ?? TOP_LEVEL}
                    onValueChange={(value) => field.onChange(value === TOP_LEVEL ? null : value)}
                    disabled={isCreating}
                  >
                    <SelectTrigger id="location-parent" className="w-full" ref={field.ref}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={TOP_LEVEL}>Not inside another location</SelectItem>
                      {parents.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError>{errors.parent_id?.message}</FieldError>
            </Field>
          )}
          {!holdsDevices && (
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
          )}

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

export const SpotCreateDialog = (props: CreateDialogProps) => (
  <LocationCreateDialog {...props} holdsDevices />
);
