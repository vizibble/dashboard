import { z } from 'zod';

import { round, sum } from '@/mcp/core/math';
import { defineTool, ToolError, type ToolContext } from '@/mcp/server/define-tool';
import {
  organisationIdInput,
  periodInput,
  resolveOrganisation,
  scopeInput,
  scopeOf,
  timeRange,
} from '@/mcp/server/results';
import type { Activity } from '@/mcp/upstream/schemas';

const DAY_MS = 86_400_000;

/** One comparison may not use up the caller's limit on the integration API (300 a minute). */
const MAX_CALLS = 60;

const CONCURRENCY = 6;

export type Totals = Pick<Activity, 'totals' | 'produced' | 'rejected' | 'oee' | 'losses'>;

const hours = (seconds: number) => round(seconds / 3600, 1);

const percent = (part: number, whole: number) => (whole > 0 ? round((part / whole) * 100, 1) : null);

const known = (values: (number | null)[]) => values.filter((value) => value !== null);

/**
 * Several activities as one. Percentages are rebuilt from the times and quantities behind them:
 * averaging them would give an hour of work the same weight as a week.
 */
export function combine(items: Totals[]) {
  const running = sum(items.map((a) => a.totals.running));

  const idle = sum(items.map((a) => a.totals.idle));

  const off = sum(items.map((a) => a.totals.off));

  const planned = sum(items.map((a) => a.totals.planned));

  const produced = known(items.map((a) => a.produced));

  const rejected = known(items.map((a) => a.rejected));

  const availability = percent(sum(items.map((a) => (a.oee.availability ?? 0) * a.totals.planned)), planned);

  const rated = items.flatMap((a) =>
    a.produced && a.oee.performance ? [{ made: a.produced, ideal: a.produced / a.oee.performance }] : [],
  );

  const performance = percent(sum(rated.map((r) => r.made)), sum(rated.map((r) => r.ideal)));

  const inspected = items.flatMap((a) =>
    a.produced && a.rejected !== null ? [{ made: a.produced, rejected: a.rejected }] : [],
  );

  const made = sum(inspected.map((r) => r.made));

  const quality = percent(Math.max(0, made - sum(inspected.map((r) => r.rejected))), made);

  const losses = new Map<string, number>();

  for (const loss of items.flatMap((a) => a.losses)) {
    losses.set(loss.reason, (losses.get(loss.reason) ?? 0) + loss.seconds);
  }

  return {
    running_hours: hours(running),
    idle_hours: hours(idle),
    off_hours: hours(off),
    planned_hours: hours(planned),
    running_percent: percent(running, running + idle + off),
    produced: produced.length > 0 ? round(sum(produced)) : null,
    rejected: rejected.length > 0 ? round(sum(rejected)) : null,
    availability_percent: availability,
    performance_percent: performance,
    quality_percent: quality,
    // Without rejects, quality counts as 100%, as on the website.
    oee_percent:
      availability !== null && performance !== null
        ? round((availability * performance * (quality ?? 100)) / 10_000, 1)
        : null,
    top_losses: [...losses]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([reason, seconds]) => ({ reason, hours: hours(seconds) })),
  };
}

/** The matching earlier window: today against the same hours yesterday, not the hours just before. */
export function previousWindow(period: string | undefined, from: Date, to: Date) {
  const span = to.getTime() - from.getTime();

  const daily = ['today', 'yesterday', '24h', 'current_shift', 'previous_shift'];

  let back = span;

  if (!period || daily.includes(period)) {
    back = Math.max(1, Math.ceil(span / DAY_MS)) * DAY_MS;
  } else if (period === 'this_week') {
    back = 7 * DAY_MS;
  } else if (period === 'this_month') {
    const start = new Date(from);

    start.setUTCMonth(start.getUTCMonth() - 1);
    back = from.getTime() - start.getTime();
  }

  return { from: new Date(from.getTime() - back), to: new Date(to.getTime() - back) };
}

/** Minutes a zone is ahead of UTC at an instant. */
function offsetMinutes(at: number, timeZone: string) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')?.value;

  const match = /([+-])(\d{2}):(\d{2})/.exec(name ?? '');

  return match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
}

/** "HH:MM" on a local calendar day as an instant. The second pass settles clock changes. */
function localInstant(day: string, clock: string, timeZone: string) {
  const wall = Date.parse(`${day}T${clock}:00Z`);

  const guess = wall - offsetMinutes(wall, timeZone) * 60_000;

  return new Date(wall - offsetMinutes(guess, timeZone) * 60_000);
}

const addDays = (day: string, count: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);

type Settings = {
  timezone: string;
  day_start: string;
  shifts: { name: string; start: string; end: string }[];
};

/** The last `days` production days, or every shift in them, up to now. */
export function windowsOf(groupBy: 'day' | 'shift', days: number, settings: Settings, now: Date) {
  const { timezone, day_start: dayStart, shifts } = settings;

  const calendarDay = new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);

  // Before the production day starts, it is still yesterday's.
  const today = localInstant(calendarDay, dayStart, timezone) > now ? addDays(calendarDay, -1) : calendarDay;

  const parts =
    groupBy === 'day' ? [{ name: null, start: dayStart, end: dayStart }] : shifts.map((shift) => shift);

  return Array.from({ length: days }, (_, index) => addDays(today, index - days + 1)).flatMap((day) =>
    parts.flatMap((part) => {
      const first = part.start < dayStart && groupBy === 'shift' ? addDays(day, 1) : day;

      const from = localInstant(first, part.start, timezone);

      const end = localInstant(part.end <= part.start ? addDays(first, 1) : first, part.end, timezone);

      const to = end > now ? now : end;

      return from < to ? [{ group: part.name ?? day, from, to }] : [];
    }),
  );
}

type Job = { deviceId: string; deviceName: string; group: string; range: Parameters<typeof timeRange>[0] };

async function activitiesOf(ctx: ToolContext, organisationId: string, jobs: Job[]) {
  if (jobs.length > MAX_CALLS) {
    throw new ToolError(
      'invalid_input',
      `That needs ${jobs.length} calculations; the limit is ${MAX_CALLS}. Choose fewer devices or days, or turn off compare_previous.`,
    );
  }
  const out: (Job & { activity: Activity })[] = [];

  const queue = [...jobs];

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const activity = await ctx.api.activity(
          ctx.delegation,
          organisationId,
          job.deviceId,
          timeRange(job.range),
        );

        out.push({ ...job, activity });
      }
    }),
  );

  return out;
}

const custom = (from: Date, to: Date) => ({ from: from.toISOString(), to: to.toISOString() });

export const comparePerformance = defineTool({
  name: 'compare_performance',
  title: 'Compare running time and output',
  description:
    "Compares running / idle / off time, output, rejects, OEE and top stop reasons in one call: between devices, or added up by day, by shift, or by any context key (operator, item, batch…). Use for 'which ran best', 'day vs night', 'worst day this week', 'who made most'. Works for anything whose template has a running rule (pumps and chillers as well as machines); the others are listed. For plain readings use query_metrics.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      ...scopeInput,
      group_by: z.enum(['device', 'day', 'shift', 'context']).default('device'),
      context_key: z.string().max(100).optional().describe("group_by context only, e.g. 'operator'."),
      days: z
        .number()
        .int()
        .min(1)
        .max(14)
        .optional()
        .describe('group_by day or shift only: how many days up to now. Default 7.'),
      compare_previous: z
        .boolean()
        .default(false)
        .describe('group_by device only: also the same period before.'),
      ...periodInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const scope = scopeOf(input);

    const byTime = input.group_by === 'day' || input.group_by === 'shift';

    if (byTime && (input.period || input.from || input.to)) {
      throw new ToolError('invalid_input', 'Grouped by day or shift, set `days` instead of a period.');
    }
    if (!byTime && input.days) {
      throw new ToolError('invalid_input', '`days` is only for group_by day or shift. Use `period`.');
    }
    if (input.group_by === 'context' && !input.context_key) {
      throw new ToolError('invalid_input', 'Name the context_key to group by; get_context lists them.');
    }

    const all = await ctx.api.devices(ctx.delegation, organisationId, {});

    const inLocation = input.location_id
      ? await ctx.api.devices(ctx.delegation, organisationId, { locationId: input.location_id })
      : null;

    const wanted = new Set(scope.device_ids.concat(inLocation?.devices.map((d) => d.id) ?? []));

    const devices = all.devices.filter((d) => wanted.has(d.id));

    if (devices.length === 0) {
      throw new ToolError('not_found', 'No devices found there.');
    }

    const period = input.period ?? (input.from ? undefined : 'today');

    let windows: { group: string | null; range: Job['range'] }[] = [
      { group: null, range: { period, from: input.from, to: input.to } },
    ];

    if (byTime) {
      const settings = await ctx.api.settings(ctx.delegation, organisationId);

      if (input.group_by === 'shift' && settings.shifts.length === 0) {
        throw new ToolError('invalid_input', 'No shifts are set up. Group by day, or add shifts first.');
      }
      windows = windowsOf(input.group_by as 'day' | 'shift', input.days ?? 7, settings, new Date()).map(
        (window) => ({ group: window.group, range: custom(window.from, window.to) }),
      );
    }

    const jobs = devices.flatMap((device) =>
      windows.map(({ group, range }) => ({
        deviceId: device.id,
        deviceName: device.name,
        group: group ?? device.id,
        range,
      })),
    );

    const comparing = input.compare_previous && input.group_by === 'device';

    if (comparing && jobs.length * 2 > MAX_CALLS) {
      throw new ToolError('invalid_input', `Comparing with before works for up to ${MAX_CALLS / 2} devices.`);
    }
    const done = await activitiesOf(ctx, organisationId, jobs);

    const usable = done.filter(({ activity }) => activity.has_rule);

    const withoutRule = devices.filter((d) => !usable.some((u) => u.deviceId === d.id)).map((d) => d.name);

    const starts = done.map(({ activity }) => activity.from.getTime());

    const ends = done.map(({ activity }) => activity.to.getTime());

    const base = {
      from: new Date(Math.min(...starts)).toISOString(),
      to: new Date(Math.max(...ends)).toISOString(),
      group_by: input.group_by,
      devices_without_running_rule: withoutRule.length > 0 ? withoutRule : undefined,
      truncated: all.truncated || undefined,
    };

    if (input.group_by === 'context') {
      const rows = Map.groupBy(
        usable.flatMap(({ activity }) => activity.by_context.filter((r) => r.key === input.context_key)),
        (row) => row.value,
      );

      return {
        ...base,
        rows: [...rows]
          .map(([value, items]) => {
            const produced = known(items.map((r) => r.produced));

            return {
              [input.context_key ?? 'value']: value,
              running_hours: hours(sum(items.map((r) => r.running))),
              produced: produced.length > 0 ? round(sum(produced)) : null,
              rejected: round(sum(items.map((r) => r.rejected))),
            };
          })
          .sort((a, b) => Number(b.produced ?? b.running_hours) - Number(a.produced ?? a.running_hours)),
        note: rows.size === 0 ? `Nothing was recorded for "${input.context_key}" here.` : undefined,
      };
    }

    const before = comparing
      ? await activitiesOf(
          ctx,
          organisationId,
          usable.map((item) => {
            const window = previousWindow(period, item.activity.from, item.activity.to);

            return { ...item, range: custom(window.from, window.to) };
          }),
        )
      : [];

    const groups = [...Map.groupBy(usable, (item) => item.group)];

    if (input.group_by === 'day') {
      groups.sort(([a], [b]) => a.localeCompare(b));
    }

    const rows = groups.map(([group, items]) => {
      const previous = before.filter((item) => item.group === group);

      const named =
        input.group_by === 'device'
          ? { device_id: group, device_name: items[0]?.deviceName }
          : { [input.group_by]: group };

      return {
        ...named,
        ...combine(items.map((item) => item.activity)),
        previous: previous[0] && {
          from: previous[0].activity.from.toISOString(),
          to: previous[0].activity.to.toISOString(),
          ...combine(previous.map((item) => item.activity)),
        },
      };
    });

    if (input.group_by === 'device') {
      rows.sort(
        (a, b) => (b.oee_percent ?? b.running_percent ?? 0) - (a.oee_percent ?? a.running_percent ?? 0),
      );
    }

    return { ...base, rows };
  },
});
