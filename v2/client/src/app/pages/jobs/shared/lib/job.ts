import { oeeContextKeys } from '@vizibble/shared/context';
import { type Job, type JobRun, rejectedCount } from '@vizibble/shared/jobs';

import { isFilled } from '@/app/pages/jobs/shared/lib/job-fields';

const countFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** Counts grouped the Indian way, e.g. 1,25,000. */
export const formatCount = (value: number) => countFormatter.format(value);

const valueOf = (values: Job['values'], key: string) => values.find((value) => value.key === key)?.value;

export const deviceRejects = (run: JobRun) => Number(valueOf(run.values, oeeContextKeys.rejected) ?? 0);

export const rejectedTotal = (run: JobRun) => rejectedCount(deviceRejects(run), run.rejects);

/** Operators of the run, the latest last. */
export function operatorsOf(run: JobRun) {
  const names = run.changes
    .filter((change) => change.key === 'operator' && change.value !== null)
    .map((change) => String(change.value));

  return [...new Set(names.reverse())].reverse();
}

/** What the job makes: the detail that starts one (the item), or just "Job". */
export const jobTitle = ({ values }: Pick<Job, 'values'>) =>
  String(values.find((value) => value.starts_job)?.value ?? 'Job');

/** The other names picked for it: who runs it, the grade… */
export const jobSubtitle = ({ values }: Pick<Job, 'values'>) =>
  values
    .filter(
      (value) => value.uses_list && !value.starts_job && value.value !== null && !isFilled(value, values),
    )
    .map((value) => value.value)
    .join(', ');

export const openRun = (job: Job) => job.runs.find((run) => !run.ended_at);

/** A planned job whose time has come. */
export const isLate = (job: Job, now: Date) =>
  job.status === 'planned' && job.planned_start !== null && job.planned_start < now;

/** One stretch of a job on the board: a run, or where it is planned. */
export type Stretch = { job: Job; run?: JobRun; deviceId: string; from: Date; to: Date | null };

export const stretchesOf = (jobs: Job[]): Stretch[] =>
  jobs
    .flatMap((job): Stretch[] => {
      if (job.status !== 'planned') {
        return job.runs.map((run) => ({
          job,
          run,
          deviceId: run.device_id,
          from: run.started_at,
          to: run.ended_at,
        }));
      }

      return job.planned_start
        ? [{ job, deviceId: job.device_id, from: job.planned_start, to: job.planned_end }]
        : [];
    })
    .sort((a, b) => a.from.getTime() - b.from.getTime());

/**
 * What a new time would overlap, as the server checks it: runs against runs and plans against plans, as a
 * plan never holds up real work. A job still running only ends when another starts after it.
 */
export function overlapping(
  stretches: Stretch[],
  { deviceId, from, to, planned, except }: Omit<Stretch, 'job'> & { planned: boolean; except?: Stretch },
  now: Date,
) {
  return stretches.find(
    (other) =>
      other.deviceId === deviceId &&
      (other.run ? other.run.id !== except?.run?.id : other.job.id !== except?.job.id) &&
      (other.job.status === 'planned') === planned &&
      !(!planned && !to && other.run && !other.to && other.from < from) &&
      (other.from.getTime() === from.getTime() ||
        (from < (other.to ?? (planned ? other.from : now)) && other.from < (to ?? (planned ? from : now)))),
  );
}
