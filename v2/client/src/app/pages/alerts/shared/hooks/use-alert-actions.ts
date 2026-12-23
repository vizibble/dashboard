import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useSendTestAlert, useSetAlertEnabled } from '@/app/pages/alerts/shared/hooks/use-alert-mutations';
import { toast } from '@/app/shared/hooks/use-toast';
import { useUrlDialog } from '@/app/shared/hooks/use-url-dialog';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const ACTIONS = ['delete', 'history'] as const;

const ACTION_PERMISSION = { delete: 'delete', history: 'read' } as const;

/** What the current member may do with alerts. */
export function useAlertPermissions() {
  const { can: hasPermission } = usePermissions();

  return {
    read: hasPermission({ alert: ['read'] }),
    create: hasPermission({ alert: ['create'] }),
    update: hasPermission({ alert: ['update'] }),
    delete: hasPermission({ alert: ['delete'] }),
  };
}

/** Dialogs for an alert (delete, history), kept in the URL. */
export function useAlertDialogs() {
  const can = useAlertPermissions();

  const { action, targetId, open, close } = useUrlDialog(
    ACTIONS.filter((candidate) => can[ACTION_PERMISSION[candidate]]),
  );

  return {
    action,
    targetId,
    can,
    openDelete: (alertId: string) => open('delete', alertId),
    openHistory: (alertId: string) => open('history', alertId),
    closeDialog: close,
  };
}

/** Pause/resume and test: quick actions that need no confirmation. */
export function useAlertQuickActions() {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: setEnabled } = useSetAlertEnabled(organisation.id);

  const { mutateAsync: sendTest, isPending: isSendingTest } = useSendTestAlert(organisation.id);

  const toggle = async (alertId: string, enabled: boolean) => {
    try {
      await setEnabled({ alertId, enabled });
      toast({ variant: 'success', title: enabled ? 'Alert resumed' : 'Alert paused' });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't update alert", description: getErrorMessage(cause) });
    }
  };

  const test = async (alertId: string) => {
    try {
      await sendTest(alertId);
      toast({
        variant: 'success',
        title: 'Test email sent',
        description: 'Check your inbox for the [Test] alert.',
      });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't send test", description: getErrorMessage(cause) });
    }
  };

  return { toggle, test, isSendingTest };
}
