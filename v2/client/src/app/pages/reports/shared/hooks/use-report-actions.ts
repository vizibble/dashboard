import { useNavigate } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import {
  useDuplicateReport,
  useSetReportEnabled,
} from '@/app/pages/reports/shared/hooks/use-report-mutations';
import { toast } from '@/app/shared/hooks/use-toast';
import { useUrlDialog } from '@/app/shared/hooks/use-url-dialog';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const ACTIONS = ['delete', 'send', 'test', 'history'] as const;

const ACTION_PERMISSION = {
  delete: 'delete',
  send: 'update',
  test: 'update',
  history: 'read',
} as const;

/** What the current member may do with reports. */
export function useReportPermissions() {
  const { can: hasPermission } = usePermissions();

  return {
    read: hasPermission({ report: ['read'] }),
    create: hasPermission({ report: ['create'] }),
    update: hasPermission({ report: ['update'] }),
    delete: hasPermission({ report: ['delete'] }),
  };
}

/** Dialogs for a report (delete, send now, test, history), kept in the URL. */
export function useReportDialogs() {
  const can = useReportPermissions();

  const { action, targetId, open, close } = useUrlDialog(
    ACTIONS.filter((candidate) => can[ACTION_PERMISSION[candidate]]),
  );

  return {
    action,
    targetId,
    can,
    openDelete: (reportId: string) => open('delete', reportId),
    openSend: (reportId: string) => open('send', reportId),
    openTest: (reportId: string) => open('test', reportId),
    openHistory: (reportId: string) => open('history', reportId),
    closeDialog: close,
  };
}

/** Pause/resume and duplicate: quick actions that need no confirmation. */
export function useReportQuickActions() {
  const { organisation } = useOrganisationContext();

  const navigate = useNavigate();

  const { mutateAsync: setEnabled, isPending: isToggling } = useSetReportEnabled(organisation.id);

  const { mutateAsync: duplicate, isPending: isDuplicating } = useDuplicateReport(organisation.id);

  const toggle = async (reportId: string, enabled: boolean) => {
    try {
      await setEnabled({ reportId, enabled });
      toast({ variant: 'success', title: enabled ? 'Report resumed' : 'Report paused' });
    } catch (cause) {
      toast({
        variant: 'destructive',
        title: "Couldn't update report",
        description: getErrorMessage(cause),
      });
    }
  };

  const duplicateAndOpen = async (reportId: string) => {
    try {
      const copy = await duplicate(reportId);

      toast({
        variant: 'success',
        title: 'Report duplicated',
        description: 'The copy is paused until you resume it.',
      });
      void navigate(`/reports/${copy.id}`);
    } catch (cause) {
      toast({
        variant: 'destructive',
        title: "Couldn't duplicate report",
        description: getErrorMessage(cause),
      });
    }
  };

  return { toggle, duplicate: duplicateAndOpen, isBusy: isToggling || isDuplicating };
}
