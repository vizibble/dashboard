import { contextQueries, jobCardQueries } from '@/app/pages/job-cards/shared/queries';
import { useQueries, useQuery } from '@tanstack/react-query';

export function useFetchJobCards(organisationId: string) {
  return useQuery(jobCardQueries.list(organisationId));
}

export const useFetchDeviceContexts = (organisationId: string, deviceIds: string[]) =>
  useQueries({ queries: deviceIds.map((deviceId) => contextQueries.device(organisationId, deviceId)) });

export const useFetchDeviceContext = (organisationId: string, deviceId: string) =>
  useQuery(contextQueries.device(organisationId, deviceId));
