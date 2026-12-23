import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { useUrlDialog } from '@/app/shared/hooks/use-url-dialog';

// Not "create" or "delete": a page can show device dialogs too, and those use the same URL params.
const ACTIONS = ['add-location', 'rename', 'delete-location'] as const;

const ACTION_PERMISSION = {
  'add-location': 'create',
  rename: 'update',
  'delete-location': 'delete',
} as const;

/** Location permissions and which location dialog is open. */
export function useLocationActions() {
  const { can: hasPermission } = usePermissions();

  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const can = {
    create: hasPermission({ location: ['create'] }),
    update: hasPermission({ location: ['update'] }),
    delete: hasPermission({ location: ['delete'] }),
  };

  // A dialog opened from a shared URL must not appear for members who can't act on it.
  const { action, targetId, open, close } = useUrlDialog(
    ACTIONS.filter((candidate) => can[ACTION_PERMISSION[candidate]]),
  );

  return {
    action,
    can,
    locations,
    // The location the open dialog acts on. For add, it is the parent.
    location: locations.find((item) => item.id === targetId),
    openCreate: (parentId?: string) => open('add-location', parentId),
    openRename: (locationId: string) => open('rename', locationId),
    openDelete: (locationId: string) => open('delete-location', locationId),
    closeDialog: close,
  };
}
