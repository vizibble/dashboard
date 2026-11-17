import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import {
  useDeleteShareLink,
  useReplaceShareLink,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import { useFetchShareLink } from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { expiryFrom } from '@/app/pages/dashboards/shared/lib/share-link';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/error-message';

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
      toast({
        variant: 'destructive',
        title: 'Unable to create the link',
        description: getErrorMessage(cause, 'Unable to complete the operation.'),
      });
    }
  };

  const turnOff = async () => {
    try {
      await remove();
      toast({ variant: 'success', title: 'Link turned off' });
    } catch (cause: unknown) {
      toast({
        variant: 'destructive',
        title: 'Unable to turn off the link',
        description: getErrorMessage(cause, 'Unable to complete the operation.'),
      });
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
