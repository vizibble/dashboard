import { useNavigate } from 'react-router-dom';

import { LocationCreateDialog } from '@/app/pages/locations/shared/components/location-create-dialog';
import { LocationDeleteDialog } from '@/app/pages/locations/shared/components/location-delete-dialog';
import { LocationRenameDialog } from '@/app/pages/locations/shared/components/location-rename-dialog';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';

export function LocationDialogs() {
  const navigate = useNavigate();

  const { action, location, closeDialog } = useLocationActions();

  return (
    <>
      <LocationCreateDialog
        open={action === 'add-location'}
        parentId={location?.id}
        onClose={closeDialog}
        onCreated={(id) => void navigate(`/locations/${id}`)}
      />
      <LocationRenameDialog />
      <LocationDeleteDialog />
    </>
  );
}
