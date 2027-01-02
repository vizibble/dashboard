import type { Activity } from '@vizibble/shared/activity';
import type { DeviceContext } from '@vizibble/shared/context';
import type { Job } from '@vizibble/shared/jobs';

import { isLate, jobSubtitle, jobTitle, openRun, rejectedTotal } from '@/app/pages/jobs/shared/lib/job';
import { takesRejects } from '@/app/pages/jobs/shared/lib/job-fields';

/** `begin` is the job that comes next: a paused or planned one, or the last one again. */
export type DeviceAction = 'new' | 'begin' | 'edit' | 'rejects' | 'end' | 'pause' | 'move' | 'why';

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
  jobs,
  activity,
  made,
  context,
  unassigned,
  now,
}: {
  /** The jobs on this device: open ones and the last finished one. */
  jobs: Job[];
  /** Today's running and stops. */
  activity?: Activity;
  /** What the running job made so far, in all its runs. */
  made: number | null;
  context?: DeviceContext;
  /** Works now without a job. */
  unassigned: boolean;
  now: Date;
}) {
  const job = jobs.find((item) => openRun(item));

  const run = job && openRun(job);

  const planned = jobs
    .filter((item) => item.status === 'planned')
    .sort((a, b) => (a.planned_start?.getTime() ?? 0) - (b.planned_start?.getTime() ?? 0));

  const paused = jobs.filter((item) => item.status === 'paused');

  const last = jobs
    .filter((item) => item.runs.length > 0)
    .sort(
      (a, b) => (b.runs.at(-1)?.started_at.getTime() ?? 0) - (a.runs.at(-1)?.started_at.getTime() ?? 0),
    )[0];

  const fields = context?.current ?? [];

  const valueOf = (key: string) => fields.find((field) => field.key === key)?.value ?? undefined;

  const period = activity?.has_rule ? activity.periods.at(-1) : undefined;

  const target = Number(valueOf('target') ?? 0);

  // Off is not lost time, so only standing idle needs a reason.
  const unexplained = activity?.stops.findLast((stop) => stop.state === 'idle' && !stop.stop);

  const forgotten = run ? now.getTime() - run.started_at.getTime() > LONG_JOB_MS : false;

  const reached = target > 0 && made !== null && made >= target;

  const rejects = takesRejects(fields);

  // Work already going on is most likely the last job carried on, not the one planned for later.
  const upcoming = paused.at(-1) ?? (unassigned ? last : (planned[0] ?? last));

  let next: DeviceAction = rejects ? 'rejects' : 'edit';

  let needsAction = false;

  if (!job) {
    next = upcoming ? 'begin' : 'new';
    needsAction = unassigned || planned.some((item) => isLate(item, now));
  } else if (unexplained) {
    next = 'why';
    needsAction = true;
  } else if (reached || forgotten) {
    next = 'end';
    needsAction = true;
  }

  return {
    job,
    run,
    /** What `begin` starts. */
    upcoming,
    planned,
    paused,
    last,
    unassigned,
    activity,
    /** Every job detail of the template, set or not. */
    fields,
    title: run && jobTitle(run),
    subtitle: run && jobSubtitle(run),
    state: period?.state,
    stateFor: period && activity ? duration(activity.to.getTime() - period.from.getTime()) : undefined,
    unexplained,
    target,
    made,
    // Unknown until the output is known; guessing zero made would carry over the full target.
    remaining: target > 0 && made !== null ? Math.max(0, target - made) : null,
    rejects,
    rejected: run ? rejectedTotal(run) : 0,
    forgotten,
    reached,
    next,
    needsAction,
  };
}

export type DeviceNow = ReturnType<typeof deviceNow>;
