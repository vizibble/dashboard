import { WarningCircleIcon } from '@phosphor-icons/react';
import type * as React from 'react';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchFilteredDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useDeleteLocation } from '@/app/pages/locations/shared/hooks/use-location-mutations';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FieldError } from '@/app/shared/components/ui/field';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { pluralise } from '@/app/shared/utils/pluralise';

function BlockedAlert({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-3 rounded-lg border p-3.5 text-xs leading-relaxed"
    >
      <WarningCircleIcon size={18} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-muted-foreground mt-1">{children}</p>
      </div>
    </div>
  );
}

export function LocationDeleteDialog() {
  const navigate = useNavigate();

  const { locationId: activeLocationId } = useParams();

  const { organisation } = useOrganisationContext();

  const { action, location, locations, closeDialog } = useLocationActions();

  const { mutateAsync, isPending: isDeleting } = useDeleteLocation(organisation.id);

  const [error, setError] = useState<string | null>(null);

  const isOpen = action === 'delete-location' && Boolean(location);

  const childCount = location ? locations.filter((item) => item.parent_id === location.id).length : 0;

  // The server refuses to delete a spot that still has devices, so check up front.
  const isSpot = Boolean(location && !location.can_have_children);

  const { data: spotDevices, isPending: isLoadingDevices } = useFetchFilteredDevices(
    organisation.id,
    { location_id: location?.id ?? '' },
    isOpen && isSpot,
  );

  const deviceCount = spotDevices?.length ?? 0;

  const canConfirm = childCount === 0 && deviceCount === 0 && !(isSpot && isLoadingDevices);

  const handleClose = () => {
    setError(null);
    closeDialog();
  };

  const handleDelete = async () => {
    if (!location || !canConfirm) {
      return;
    }
    const { id, name, parent_id: parentId } = location;

    try {
      await mutateAsync(id);
      handleClose();
      toast({
        variant: 'success',
        title: 'Location deleted',
        description: `"${name}" has been permanently deleted.`,
      });
      if (activeLocationId === id) {
        void navigate(parentId ? `/locations/${parentId}` : '/locations', { replace: true });
      }
    } catch (cause: unknown) {
      setError(getErrorMessage(cause, "Couldn't delete location."));
    }
  };

  return (
    <ConfirmDialog
      open={isOpen}
      onClose={handleClose}
      onConfirm={() => void handleDelete()}
      title={`Delete ${location ? `"${location.name}"` : 'location'}?`}
      description={`${location?.name ?? 'This location'} will be deleted. This cannot be undone.`}
      confirmLabel="Delete location"
      confirmDisabled={!canConfirm}
      destructive
      isPending={isDeleting}
    >
      {childCount > 0 && (
        <BlockedAlert title="This location can't be deleted yet">
          Move or delete the{' '}
          <span className="text-foreground font-semibold">{pluralise(childCount, 'location')}</span> inside it
          first.
        </BlockedAlert>
      )}
      {deviceCount > 0 && (
        <BlockedAlert title="This location still has machines">
          Move or delete the{' '}
          <span className="text-foreground font-semibold">{pluralise(deviceCount, 'machine')}</span> here
          first.
        </BlockedAlert>
      )}
      <FieldError>{error}</FieldError>
    </ConfirmDialog>
  );
}
