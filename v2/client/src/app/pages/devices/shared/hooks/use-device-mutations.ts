import { type QueryClient, useMutation, useQueryClient } from '@tanstack/react-query';

import { analyticsQueries } from '@/app/pages/dashboards/shared/queries';
import { createDevice, deleteDevice, rotateDeviceKey, updateDevice } from '@/app/pages/devices/shared/api';
import { deviceQueries } from '@/app/pages/devices/shared/queries';
import type { CreateDeviceInput, UpdateDeviceInput } from '@/app/pages/devices/shared/types';
import { templateQueries } from '@/app/pages/templates/shared/queries';

/**
 * Everything derived from the device set: device lists (incl. per-location),
 * template device counts, and analytics (device status, metric discovery).
 */
function invalidateDeviceDependents(queryClient: QueryClient, organisationId: string) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: deviceQueries.list(organisationId).queryKey }),
    queryClient.invalidateQueries({ queryKey: templateQueries.all(organisationId) }),
    queryClient.invalidateQueries({ queryKey: analyticsQueries.all(organisationId) }),
  ]);
}

/** Registers a device. */
export function useCreateDevice(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: CreateDeviceInput) => createDevice(organisationId, values),
    onSuccess: () => invalidateDeviceDependents(queryClient, organisationId),
  });
}

export function useUpdateDevice(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ deviceId, values }: { deviceId: string; values: UpdateDeviceInput }) =>
      updateDevice(organisationId, deviceId, values),
    onSuccess: async (device) => {
      await queryClient.invalidateQueries({
        queryKey: deviceQueries.detail(organisationId, device.id).queryKey,
      });
      await invalidateDeviceDependents(queryClient, organisationId);
    },
  });
}

export function useDeleteDevice(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (deviceId: string) => deleteDevice(organisationId, deviceId),
    onSuccess: async (_, deviceId) => {
      queryClient.removeQueries({
        queryKey: deviceQueries.detail(organisationId, deviceId).queryKey,
        exact: true,
      });
      await invalidateDeviceDependents(queryClient, organisationId);
    },
  });
}

export function useRotateDeviceKey(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (deviceId: string) => rotateDeviceKey(organisationId, deviceId),
    onSuccess: (_, deviceId) =>
      queryClient.invalidateQueries({ queryKey: deviceQueries.detail(organisationId, deviceId).queryKey }),
  });
}
