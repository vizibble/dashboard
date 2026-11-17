import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createAlert,
  deleteAlert,
  sendTestAlert,
  setAlertEnabled,
  updateAlert,
} from '@/app/pages/alerts/shared/api';
import { alertQueries } from '@/app/pages/alerts/shared/queries';
import type { AlertDetail, AlertInput } from '@/app/pages/alerts/shared/types';

function useStoreAlert(organisationId: string) {
  const queryClient = useQueryClient();

  return async (alert: AlertDetail) => {
    queryClient.setQueryData(alertQueries.detail(organisationId, alert.id).queryKey, alert);
    await queryClient.invalidateQueries({ queryKey: alertQueries.list(organisationId).queryKey });
  };
}

export function useCreateAlert(organisationId: string) {
  const store = useStoreAlert(organisationId);

  return useMutation({
    mutationFn: (values: AlertInput) => createAlert(organisationId, values),
    onSuccess: store,
  });
}

export function useUpdateAlert(organisationId: string) {
  const store = useStoreAlert(organisationId);

  return useMutation({
    mutationFn: ({ alertId, values }: { alertId: string; values: AlertInput }) =>
      updateAlert(organisationId, alertId, values),
    onSuccess: store,
  });
}

export function useSetAlertEnabled(organisationId: string) {
  const store = useStoreAlert(organisationId);

  return useMutation({
    mutationFn: ({ alertId, enabled }: { alertId: string; enabled: boolean }) =>
      setAlertEnabled(organisationId, alertId, enabled),
    onSuccess: store,
  });
}

export function useDeleteAlert(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (alertId: string) => deleteAlert(organisationId, alertId),
    onSuccess: async (_, alertId) => {
      queryClient.removeQueries({
        queryKey: alertQueries.detail(organisationId, alertId).queryKey,
        exact: true,
      });
      await queryClient.invalidateQueries({ queryKey: alertQueries.list(organisationId).queryKey });
    },
  });
}

export function useSendTestAlert(organisationId: string) {
  return useMutation({ mutationFn: (alertId: string) => sendTestAlert(organisationId, alertId) });
}
