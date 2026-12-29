import type { Creatable, CreateDialogProps } from '@/app/pages/(organisation)/shared/types';
import { DashboardCreateDialog } from '@/app/pages/dashboards/shared/components/dialogs/dashboard-action-dialogs';

const OrganisationDashboardDialog = ({ onClose, onCreated, ...props }: CreateDialogProps) => (
  <DashboardCreateDialog
    {...props}
    target={{ scope: 'organisation' }}
    isFirst={false}
    onClose={onClose}
    onCreated={(id) => {
      onClose();
      onCreated(id);
    }}
  />
);

export const NEW_DASHBOARD: Creatable = {
  noun: 'dashboard',
  permission: { dashboard: ['create'] },
  Dialog: OrganisationDashboardDialog,
};
