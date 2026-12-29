import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardFormFields } from '@/app/pages/dashboards/shared/components/dialogs/dashboard-form-fields';
import { useDashboardForm } from '@/app/pages/dashboards/shared/hooks/use-dashboard-form';
import {
  useDeleteDashboard,
  useDeleteWidget,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import type { DashboardDetail, DashboardTarget, Widget } from '@/app/pages/dashboards/shared/types';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { toast, toastError } from '@/app/shared/hooks/use-toast';

type DashboardCreateDialogProps = {
  target: DashboardTarget;
  open: boolean;
  /** No dashboards exist on this page yet. */
  isFirst: boolean;
  initialName?: string;
  onClose: () => void;
  onCreated: (dashboardId: string) => void;
};

export function DashboardCreateDialog({
  target,
  open,
  isFirst,
  initialName,
  onClose,
  onCreated,
}: DashboardCreateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        {open && (
          <DashboardCreateForm
            target={target}
            isFirst={isFirst}
            initialName={initialName}
            onClose={onClose}
            onCreated={onCreated}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DashboardCreateForm({
  target,
  isFirst,
  initialName,
  onClose,
  onCreated,
}: Omit<DashboardCreateDialogProps, 'open'>) {
  const { form, onSubmit, isSaving } = useDashboardForm({
    target,
    existing: null,
    isFirst,
    initialName,
    onClose,
    onCreated,
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>New dashboard</DialogTitle>
        <DialogDescription>Give it a name. You can add widgets after it is created.</DialogDescription>
      </DialogHeader>
      <DashboardFormFields
        form={form}
        onSubmit={onSubmit}
        isSaving={isSaving}
        onClose={onClose}
        isEditing={false}
      />
    </>
  );
}

type DashboardEditDialogProps = {
  target: DashboardTarget;
  /** The dashboard to edit; null = closed. */
  dashboard: DashboardDetail | null;
  onClose: () => void;
};

export function DashboardEditDialog({ target, dashboard, onClose }: DashboardEditDialogProps) {
  return (
    <Dialog open={dashboard !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {dashboard !== null && (
          <DashboardEditForm key={dashboard.id} target={target} existing={dashboard} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DashboardEditForm({
  target,
  existing,
  onClose,
}: Omit<DashboardEditDialogProps, 'dashboard'> & { existing: DashboardDetail }) {
  const { form, onSubmit, isSaving } = useDashboardForm({
    target,
    existing,
    isFirst: false,
    onClose,
    onCreated: () => undefined,
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit dashboard</DialogTitle>
        <DialogDescription>Rename the dashboard or change who sees it.</DialogDescription>
      </DialogHeader>
      <DashboardFormFields form={form} onSubmit={onSubmit} isSaving={isSaving} onClose={onClose} isEditing />
    </>
  );
}

type DeleteDashboardDialogProps = {
  open: boolean;
  dashboard: DashboardDetail | undefined;
  onClose: () => void;
  onDeleted: () => void;
};

export function DeleteDashboardDialog({ open, dashboard, onClose, onDeleted }: DeleteDashboardDialogProps) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: deleteDashboard, isPending } = useDeleteDashboard(organisation.id);

  const remove = async () => {
    if (!dashboard) {
      return;
    }
    try {
      await deleteDashboard(dashboard.id);
      toast({ variant: 'success', title: 'Dashboard deleted' });
      onDeleted();
    } catch (cause: unknown) {
      toastError("Couldn't delete dashboard", cause);
    } finally {
      onClose();
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onClose={onClose}
      onConfirm={() => void remove()}
      title="Delete dashboard?"
      description={`"${dashboard?.name ?? ''}" and its widgets will be deleted for everyone. Device data is not affected.`}
      confirmLabel="Delete dashboard"
      destructive
      isPending={isPending}
    />
  );
}

type RemoveWidgetDialogProps = {
  dashboardId: string;
  /** The widget to remove; null = closed. */
  widget: Widget | null;
  onClose: () => void;
};

export function RemoveWidgetDialog({ dashboardId, widget, onClose }: RemoveWidgetDialogProps) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: deleteWidget, isPending } = useDeleteWidget(organisation.id, dashboardId);

  const remove = async () => {
    if (!widget) {
      return;
    }
    try {
      await deleteWidget(widget.id);
      toast({ variant: 'success', title: 'Widget removed' });
    } catch (cause: unknown) {
      toastError("Couldn't remove widget", cause);
    } finally {
      onClose();
    }
  };

  return (
    <ConfirmDialog
      open={widget !== null}
      onClose={onClose}
      onConfirm={() => void remove()}
      title="Remove widget?"
      description={`"${widget?.title ?? ''}" will be removed from this dashboard. Device data is not affected.`}
      confirmLabel="Remove widget"
      destructive
      isPending={isPending}
    />
  );
}
