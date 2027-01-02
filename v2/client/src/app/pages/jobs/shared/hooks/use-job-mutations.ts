import { useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  CreateJobsInput,
  CreateRejectInput,
  StartJobInput,
  UndoJobsInput,
  UpdateJobInput,
  UpdateJobRunInput,
} from '@vizibble/shared/jobs';

import { activityQueries } from '@/app/pages/activity/shared/queries';
import {
  addReject,
  createJobs,
  deleteJob,
  deleteReject,
  startJob,
  undoJobs,
  updateJob,
  updateJobRun,
} from '@/app/pages/jobs/shared/api';
import { contextQueries, jobQueries } from '@/app/pages/jobs/shared/queries';

export function useJobMutations(organisationId: string) {
  const queryClient = useQueryClient();

  // A run's values are the device's context, which OEE reads, so all three are refreshed.
  const onSuccess = () =>
    Promise.all(
      [jobQueries, contextQueries, activityQueries].map((queries) =>
        queryClient.invalidateQueries({ queryKey: queries.all(organisationId) }),
      ),
    );

  return {
    create: useMutation({
      mutationFn: (values: CreateJobsInput) => createJobs(organisationId, values),
      onSuccess,
    }),
    start: useMutation({
      mutationFn: ({ id, values }: { id: string; values: StartJobInput }) =>
        startJob(organisationId, id, values),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateJobInput }) =>
        updateJob(organisationId, id, values),
      onSuccess,
    }),
    updateRun: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateJobRunInput }) =>
        updateJobRun(organisationId, id, values),
      onSuccess,
    }),
    undo: useMutation({ mutationFn: (values: UndoJobsInput) => undoJobs(organisationId, values), onSuccess }),
    remove: useMutation({ mutationFn: (id: string) => deleteJob(organisationId, id), onSuccess }),
    addReject: useMutation({
      mutationFn: ({ runId, values }: { runId: string; values: CreateRejectInput }) =>
        addReject(organisationId, runId, values),
      onSuccess,
    }),
    removeReject: useMutation({
      mutationFn: ({ runId, rejectId }: { runId: string; rejectId: string }) =>
        deleteReject(organisationId, runId, rejectId),
      onSuccess,
    }),
  };
}
