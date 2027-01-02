import { useQueries, useQuery } from '@tanstack/react-query';
import type { Job } from '@vizibble/shared/jobs';

import { activityQueries } from '@/app/pages/activity/shared/queries';
import { contextQueries, jobQueries } from '@/app/pages/jobs/shared/queries';

export function useFetchJobs(organisationId: string) {
  return useQuery(jobQueries.list(organisationId));
}

export function useFetchJobSchedule(organisationId: string, params: { date?: string; days: number }) {
  return useQuery(jobQueries.schedule(organisationId, params));
}

export const useFetchDeviceContexts = (organisationId: string, deviceIds: string[]) =>
  useQueries({ queries: deviceIds.map((deviceId) => contextQueries.device(organisationId, deviceId)) });

export const useFetchDeviceContext = (organisationId: string, deviceId: string) =>
  useQuery(contextQueries.device(organisationId, deviceId));

/** What each job has made in all its runs, by job id; missing until every run is known. */
export function useJobsMade(organisationId: string, jobs: Job[]) {
  const runs = jobs.flatMap((job) => job.runs.map((run) => ({ jobId: job.id, run })));

  const results = useQueries({
    queries: runs.map(({ run }) =>
      run.ended_at
        ? activityQueries.activity(organisationId, run.device_id, {
            timeRange: 'custom',
            timeFrom: run.started_at.toISOString(),
            timeTo: run.ended_at.toISOString(),
          })
        : activityQueries.since(organisationId, run.device_id, run.started_at),
    ),
  });

  const made = new Map<string, number>();

  for (const job of jobs) {
    const parts = results.flatMap((result, index) =>
      runs[index]?.jobId === job.id ? [result.data?.made ?? null] : [],
    );

    if (!parts.includes(null)) {
      made.set(
        job.id,
        parts.reduce<number>((total, part) => total + (part ?? 0), 0),
      );
    }
  }

  return made;
}
