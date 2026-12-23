import { deviceActivity } from '@/lib/activity/device-activity';
import { resolveScope } from '@/lib/analytics/analytics-engine';
import type { Calendar } from '@/lib/analytics/time-range';
import { listShiftWindowsQuery } from '@/models/activity.models';

type Scope = Parameters<typeof resolveScope>[1];

type Device = Awaited<ReturnType<typeof resolveScope>>['devices'][number];

const MINUTE = 60_000;

const DAY = 1440 * MINUTE;

/**
 * Minutes since the machine last sent data. Null when nothing can be said: it never sent, or it
 * has been quiet since before this shift and the shift is younger than the limit.
 */
function quietMinutes(device: Device, since: Date, limit: number, now: Date) {
  if (!device.lastSeenAt) {
    return null;
  }
  const from = Math.max(device.lastSeenAt.getTime(), since.getTime());

  const minutes = Math.floor((now.getTime() - from) / MINUTE);

  return device.lastSeenAt <= since && minutes < limit ? null : minutes;
}

/** Minutes the machine has been stopped; 0 while it runs, null when off or without a running rule. */
async function stoppedMinutes(organisationId: string, device: Device, since: Date, limit: number, now: Date) {
  // An hour past the limit is enough to know the limit was crossed.
  const from = new Date(Math.max(since.getTime(), now.getTime() - (limit + 60) * MINUTE));

  const activity = await deviceActivity(organisationId, device.id, { from, to: now }, null);

  const period = activity.periods.at(-1);

  if (!activity.has_rule || !period || period.state === 'off') {
    return null;
  }
  if (period.state === 'running') {
    return 0;
  }
  const minutes = Math.floor((now.getTime() - period.from.getTime()) / MINUTE);

  return period.from <= since && minutes < limit ? null : minutes;
}

/** The current value of a machine state metric for every machine in scope. */
export async function machineStateValues(
  metricKey: string,
  scope: Scope,
  limit: number,
  calendar: Calendar,
  now = new Date(),
) {
  const { organisationId, timezone } = calendar;

  const [{ devices }, shifts] = await Promise.all([
    resolveScope(organisationId, scope),
    listShiftWindowsQuery(organisationId, timezone, new Date(now.getTime() - DAY), now),
  ]);

  // With shifts set, nothing is judged between them: machines are meant to be idle then.
  const shift = shifts?.find((window) => window.from <= now && now < window.to);

  const since = shifts ? shift?.from : new Date(now.getTime() - DAY);

  return Promise.all(
    devices.map(async (device) => {
      let value: number | null = null;

      if (since) {
        value =
          metricKey === 'minutes_stopped'
            ? await stoppedMinutes(organisationId, device, since, limit, now)
            : quietMinutes(device, since, limit, now);
      }

      return { device_id: device.id, device_name: device.name, value };
    }),
  );
}
