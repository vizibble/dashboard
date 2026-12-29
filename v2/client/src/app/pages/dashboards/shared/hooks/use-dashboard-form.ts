import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import {
  useCreateDashboard,
  useUpdateDashboard,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-mutations';
import {
  dashboardFormDefaults,
  dashboardFormSchema,
  toCreateDashboardInput,
  toDashboardInput,
  type DashboardFormValues,
} from '@/app/pages/dashboards/shared/lib/dashboard-form';
import type { DashboardDetail, DashboardTarget } from '@/app/pages/dashboards/shared/types';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

type UseDashboardFormOptions = {
  target: DashboardTarget;
  existing: DashboardDetail | null;
  /** No dashboards exist on this page yet. */
  isFirst: boolean;
  initialName?: string;
  onClose: () => void;
  onCreated: (dashboardId: string) => void;
};

/** Create/settings form for a dashboard. */
export function useDashboardForm({
  target,
  existing,
  isFirst,
  initialName,
  onClose,
  onCreated,
}: UseDashboardFormOptions) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: create, isPending: isCreating } = useCreateDashboard(organisation.id);

  const { mutateAsync: update, isPending: isUpdating } = useUpdateDashboard(organisation.id);

  const form = useForm<DashboardFormValues>({
    resolver: zodResolver(dashboardFormSchema),
    defaultValues: dashboardFormDefaults(existing, isFirst, initialName),
  });

  const { setError } = form;

  const save = async (values: DashboardFormValues) => {
    if (existing) {
      await update({
        dashboardId: existing.id,
        values: toDashboardInput(values),
      });
      toast({ variant: 'success', title: 'Dashboard saved' });
      onClose();

      return;
    }
    const created = await create(toCreateDashboardInput(values, target));

    toast({ variant: 'success', title: 'Dashboard created' });
    onCreated(created.id);
  };

  const onSubmit = async (values: DashboardFormValues) => {
    try {
      await save(values);
    } catch (cause: unknown) {
      setError('root', {
        message: getErrorMessage(cause, "Couldn't save dashboard."),
      });
    }
  };

  return {
    form,
    onSubmit: form.handleSubmit(onSubmit),
    isSaving: isCreating || isUpdating,
  };
}
