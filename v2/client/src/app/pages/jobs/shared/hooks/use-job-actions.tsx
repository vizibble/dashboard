import type { CreateJobsInput, Job, JobRun, UpdateJobInput } from '@vizibble/shared/jobs';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useJobMutations } from '@/app/pages/jobs/shared/hooks/use-job-mutations';
import { jobTitle, openRun } from '@/app/pages/jobs/shared/lib/job';
import { ToastAction } from '@/app/shared/components/ui/toast';
import { toast, toastError } from '@/app/shared/hooks/use-toast';

/** Long enough to read and reach the button. */
const UNDO_MS = 8_000;

/**
 * Everything done to a job in one tap. Each says what happened and can be taken back, so none of them
 * asks first. `jobs` are the jobs known now, to find what a start ends.
 */
export function useJobActions(jobs: Job[]) {
  const { organisation } = useOrganisationContext();

  const { create, start, update, updateRun, undo } = useJobMutations(organisation.id);

  const done = (title: string, takeBack: () => Promise<unknown>) => {
    toast({
      variant: 'success',
      title,
      duration: UNDO_MS,
      action: (
        <ToastAction
          altText="Undo"
          className="pointer-coarse:h-11"
          onClick={() => {
            takeBack().catch((cause: unknown) => toastError("Couldn't undo", cause));
          }}
        >
          Undo
        </ToastAction>
      ),
    });
  };

  const runningOn = (deviceId: string) =>
    jobs.flatMap((job) => openRun(job) ?? []).find((run) => run.device_id === deviceId);

  /** Resolves false when it was refused; the reason is shown. */
  const attempt = async (title: string, work: () => Promise<unknown>) => {
    try {
      await work();

      return true;
    } catch (cause) {
      toastError(title, cause);

      return false;
    }
  };

  return {
    isPending: [create, start, update, updateRun].some((mutation) => mutation.isPending),

    /** Starts, plans or adds jobs. Throws when refused, for the form to show. */
    add: async (input: CreateJobsInput['jobs']) => {
      const ended = input.flatMap((job) => (job.ends_at ? [] : (runningOn(job.device_id) ?? [])));

      const made = await create.mutateAsync({ jobs: input });

      const started = new Set(made.flatMap((job) => (job.status === 'running' ? [job.device_id] : [])));

      const [first] = made;

      const word = { planned: 'planned', running: 'started', paused: 'added', done: 'added' };

      done(
        made.length === 1 && first
          ? `${jobTitle(first)} ${word[first.status]} on ${first.device_name}`
          : `${made.length} jobs ${first ? word[first.status] : ''}`,
        () =>
          undo.mutateAsync({
            job_ids: made.map((job) => job.id),
            reopen_run_ids: ended.flatMap((run) => (started.has(run.device_id) ? [run.id] : [])),
          }),
      );
    },

    /** Starts a planned job or resumes a paused one, or moves a running one to another device. */
    start: (job: Job, deviceId = job.device_id) =>
      attempt("Couldn't start the job", async () => {
        const ended = runningOn(deviceId);

        const moved = openRun(job);

        const resumed = job.status === 'paused';

        const result = await start.mutateAsync({ id: job.id, values: { device_id: deviceId } });

        done(
          `${jobTitle(job)} ${moved ? 'moved to' : resumed ? 'resumed on' : 'started on'} ${result.device_name}`,
          async () => {
            await undo.mutateAsync({ job_ids: [job.id], reopen_run_ids: ended ? [ended.id] : [] });
            if (moved) {
              await updateRun.mutateAsync({ id: moved.id, values: { ended_at: null } });
            }
          },
        );
      }),

    end: (job: Job, run: JobRun, paused = false) =>
      attempt(`Couldn't ${paused ? 'pause' : 'end'} the job`, async () => {
        await updateRun.mutateAsync({ id: run.id, values: { ended_at: new Date().toISOString(), paused } });
        done(`${jobTitle(job)} ${paused ? 'paused' : 'ended'} on ${run.device_name}`, () =>
          updateRun.mutateAsync({ id: run.id, values: { ended_at: null } }),
        );
      }),

    /** Moves a planned job in time or to another device. */
    plan: (job: Job, values: UpdateJobInput, title: string) =>
      attempt("Couldn't move the job", async () => {
        await update.mutateAsync({ id: job.id, values });
        done(title, () =>
          update.mutateAsync({
            id: job.id,
            values: {
              device_id: job.device_id,
              planned_start: job.planned_start?.toISOString(),
              planned_end: job.planned_end?.toISOString() ?? null,
            },
          }),
        );
      }),
  };
}
