import type { Activity } from '@vizibble/shared/activity';
import type { JobSchedule } from '@vizibble/shared/jobs';

import type { Stretch } from '@/app/pages/jobs/shared/lib/job';

const HOUR = 60 * 60_000;

/** Shorter than this is a test run or a stray count, not work someone forgot to enter. */
const MIN_UNASSIGNED_MS = 5 * 60_000;

/** Time a device worked without a job. */
export type Unassigned = { from: Date; to: Date; running: boolean };

/** Between the jobs of one device: from when it first ran to when it last did. */
export function unassignedOf(activity: Activity, stretches: Stretch[]): Unassigned[] {
  const end = activity.to.getTime();

  const free: [number, number][] = [];

  let at = activity.from.getTime();

  for (const { run, from, to } of stretches) {
    if (run) {
      if (from.getTime() > at) {
        free.push([at, Math.min(from.getTime(), end)]);
      }
      at = Math.max(at, (to ?? activity.to).getTime());
    }
  }
  free.push([at, end]);

  return free.flatMap(([start, stop]) => {
    const ran = activity.periods
      .filter((period) => period.state === 'running')
      .map((period) => [Math.max(start, period.from.getTime()), Math.min(stop, period.to.getTime())] as const)
      .filter(([from, to]) => to > from);

    const first = ran[0];

    const last = ran.at(-1);

    return first && last && ran.reduce((sum, [from, to]) => sum + to - from, 0) >= MIN_UNASSIGNED_MS
      ? [{ from: new Date(first[0]), to: new Date(last[1]), running: stop === end && last[1] === end }]
      : [];
  });
}

/** The hours to show: the shifts of the day, widened to whole hours when something happened outside them. */
export function boardRange(
  schedule: JobSchedule,
  days: number,
  shown: { from: Date; to: Date | null }[],
  now: Date,
) {
  const from = schedule.from.getTime();

  const to = schedule.to.getTime();

  if (days > 1 || schedule.shifts.length === 0) {
    return { from, to };
  }
  const inside = (time: number) => Math.min(to, Math.max(from, time));

  const times = shown.flatMap((item) => [
    inside(item.from.getTime()),
    inside((item.to ?? (item.from > now ? item.from : now)).getTime()),
  ]);

  if (now.getTime() >= from && now.getTime() < to) {
    times.push(now.getTime());
  }

  return {
    from: Math.max(
      from,
      Math.min(
        ...schedule.shifts.map((shift) => shift.from.getTime()),
        // A job carried over from the day before does not stretch the board back.
        ...times.filter((time) => time > from).map((time) => Math.floor(time / HOUR) * HOUR),
      ),
    ),
    to: Math.min(
      to,
      Math.max(
        ...schedule.shifts.map((shift) => shift.to.getTime()),
        ...times.filter((time) => time < to).map((time) => Math.ceil(time / HOUR) * HOUR),
      ),
    ),
  };
}

/** A YYYY-MM-DD date some days on. */
export function addDays(date: string, days: number) {
  const next = new Date(`${date}T00:00:00Z`);

  next.setUTCDate(next.getUTCDate() + days);

  return next.toISOString().slice(0, 10);
}

/** The Monday of a date's week. */
export const weekStart = (date: string) =>
  addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
