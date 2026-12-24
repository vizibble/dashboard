import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import {
  useDeleteShareLink,
  useReplaceShareLink,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import { useFetchShareLink } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { expiryFrom } from '@/app/pages/dashboards/shared/lib/share-link';
import { toast, toastError } from '@/app/shared/hooks/use-toast';

/** Create, replace or turn off a dashboard's public link. */
export function useShareLink(dashboardId: string) {
  const { organisation } = useOrganisationContext();

  const {
    data: link = null,
    isPending: isLoading,
    isError,
  } = useFetchShareLink(organisation.id, dashboardId);

  const { mutateAsync: replace, isPending: isReplacing } = useReplaceShareLink(organisation.id, dashboardId);

  const { mutateAsync: remove, isPending: isRemoving } = useDeleteShareLink(organisation.id, dashboardId);

  const create = async (expiresInDays: number | null) => {
    try {
      await replace({ expires_at: expiryFrom(expiresInDays) });
      toast({
        variant: 'success',
        title: link ? 'New link created' : 'Link created',
        description: link ? 'The previous link no longer works.' : undefined,
      });
    } catch (cause: unknown) {
      toastError("Couldn't create the link", cause);
    }
  };

  const turnOff = async () => {
    try {
      await remove();
      toast({ variant: 'success', title: 'Link turned off' });
    } catch (cause: unknown) {
      toastError("Couldn't turn off the link", cause);
    }
  };

  return {
    link,
    isLoading,
    isError,
    isSaving: isReplacing || isRemoving,
    create,
    turnOff,
  };
}
