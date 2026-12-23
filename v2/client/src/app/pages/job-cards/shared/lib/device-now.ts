import type { Activity } from '@vizibble/shared/activity';
import type { DeviceContext } from '@vizibble/shared/context';
import type { JobCard } from '@vizibble/shared/job-cards';

import { rejectedTotal } from '@/app/pages/job-cards/shared/lib/job';
import { isFilled, takesRejects } from '@/app/pages/job-cards/shared/lib/job-fields';

export type DeviceAction = 'start' | 'change' | 'rejects' | 'end' | 'move' | 'why';

/** A job open this long was probably forgotten. */
const LONG_JOB_MS = 24 * 60 * 60_000;

/** "14 min", "3 h 5 min". */
function duration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));

  const hours = Math.floor(minutes / 60);

  if (hours === 0) {
    return `${minutes} min`;
  }

  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}

/** What one device is doing now, and the one thing to do next on it. */
export function deviceNow({
  job,
  activity,
  sinceStart,
  context,
  now,
}: {
  /** The running job, if any. */
  job?: JobCard;
  /** Today's running and stops. */
  activity?: Activity;
  /** Activity since the job started. */
  sinceStart?: Activity;
  context?: DeviceContext;
  now: number;
}) {
  const fields = context?.current ?? [];

  const valueOf = (key: string) => fields.find((field) => field.key === key)?.value ?? undefined;

  const period = activity?.has_rule ? activity.periods.at(-1) : undefined;

  const target = Number(valueOf('target') ?? 0);

  const made = job && sinceStart?.made != null ? Math.floor(sinceStart.made) : null;

  // Off is not lost time, so only standing idle needs a reason.
  const unexplained = activity?.stops.findLast((stop) => stop.state === 'idle' && !stop.stop);

  const forgotten = job ? now - job.started_at.getTime() > LONG_JOB_MS : false;

  const reached = target > 0 && made !== null && made >= target;

  const rejects = takesRejects(fields);

  let next: DeviceAction | undefined = rejects ? 'rejects' : undefined;

  let needsAction = false;

  if (!job) {
    next = 'start';
    needsAction = period?.state === 'running';
  } else if (unexplained) {
    next = 'why';
    needsAction = true;
  } else if (reached || forgotten) {
    next = 'end';
    needsAction = true;
  }

  return {
    job,
    activity,
    /** Every job detail of the template, set or not. */
    fields,
    /** What the job is, and the first other thing picked for it (who runs it). */
    title: fields.find((field) => field.starts_job)?.value,
    subtitle: fields.find((field) => field.uses_list && !field.starts_job && !isFilled(field, fields))?.value,
    state: period?.state,
    stateFor: period && activity ? duration(activity.to.getTime() - period.from.getTime()) : undefined,
    unexplained,
    target,
    made,
    // Unknown until the output is known; guessing zero made would carry over the full target.
    remaining: target > 0 && made !== null ? Math.max(0, target - made) : null,
    rejects,
    rejected: job ? rejectedTotal(job) : 0,
    forgotten,
    reached,
    next,
    needsAction,
  };
}

export type DeviceNow = ReturnType<typeof deviceNow>;
