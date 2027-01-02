import type { Activity, DeviceState, Stop } from '@vizibble/shared/activity';
import { oeeContextKeys } from '@vizibble/shared/context';

const MINUTE = 60_000;

/** Shorter stops are normal pauses, not listed for a reason. */
const MIN_STOP_MS = 5 * MINUTE;

/** A reading summarised per minute (only minutes with data). */
export type MinuteData = { minute: number; first: number; last: number; avg: number };

/** One change of one context key; sorted by `at`, starting with the values in force at `from`. */
export type ContextChangeInput = {
  key: string;
  label: string;
  at: Date;
  value: string | number | null;
};

export type ActivityInput = {
  from: Date;
  to: Date;
  /** No data for `offAfterMs` means off; shorter gaps keep the last state (slow reporting). */
  /** Not working for less than `idleAfterMs` (default one minute) is a pause and counts as running. */
  rule: { kind: 'changes' | 'above'; threshold: number | null; offAfterMs: number; idleAfterMs?: number };
  /** Made per minute, when the template counts output in its own field; null: the running counter. */
  output: Map<number, number> | null;
  /** `output` is the running counter's own counts, so counts per unit turns it into pieces. */
  outputInCounts?: boolean;
  /** The running-rule reading; may start up to rule.offAfterMs before `from` for context. */
  minutes: MinuteData[];
  /** Rejects from the job cards that ended in the range; null when none gave a value. */
  rejected: number | null;
  /** Shift windows; null when no shifts are set, so the whole range is shift time. */
  shifts: { from: Date; to: Date }[] | null;
  context: ContextChangeInput[];
  /** Sorted by start. */
  stops: Stop[];
};

type Minute = {
  at: number;
  state: DeviceState;
  /** Units made in this minute. */
  units: number;
  /** Ideal units for this minute, or null when no ideal rate is set. */
  ideal: number | null;
  shift: boolean;
  /** Text context values in force, by key. */
  labels: Map<string, string>;
};

const covers = (from: Date, to: Date, at: number) => from.getTime() <= at && at < to.getTime();

const round = (value: number) => Math.round(value * 1000) / 1000;

/** What a counter went up by in each minute; a counter that went down was reset and counts from zero. */
function counterDeltas(minutes: MinuteData[]) {
  const deltas = new Map<number, number>();

  let previous: number | undefined;

  for (const data of minutes) {
    const delta = previous === undefined ? data.last - data.first : data.last - previous;

    deltas.set(data.minute, delta < 0 ? data.last : delta);
    previous = data.last;
  }

  return deltas;
}

/** Running / idle / off for each minute from `firstAt`. */
function statesOf(input: ActivityInput, counts: Map<number, number>, firstAt: number) {
  const byMinute = new Map(input.minutes.map((data) => [data.minute, data]));

  const states: DeviceState[] = [];

  let lastDataAt = -Infinity;

  let state: DeviceState = 'off';

  for (let at = firstAt; at < input.to.getTime(); at += MINUTE) {
    const data = byMinute.get(at);

    if (data) {
      if (input.rule.kind === 'changes') {
        state = (counts.get(at) ?? 0) > 0 || data.first !== data.last ? 'running' : 'idle';
      } else {
        state = data.avg > (input.rule.threshold ?? 0) ? 'running' : 'idle';
      }
      lastDataAt = at;
    } else if (at - lastDataAt >= input.rule.offAfterMs) {
      state = 'off';
    }
    states.push(state);
  }

  // A short pause between running and whatever comes next is still running.
  const idleAfter = (input.rule.idleAfterMs ?? MINUTE) / MINUTE;

  let from = 0;

  while (from < states.length) {
    let to = from + 1;

    while (states[to] === states[from]) {
      to++;
    }
    if (states[from] === 'idle' && states[from - 1] === 'running' && to - from < idleAfter) {
      states.fill('running', from, to);
    }
    from = to;
  }

  return states;
}

/** Running / idle / off for each minute of the range, with what it made and the context in force. */
function classify(input: ActivityInput): Minute[] {
  const byMinute = new Map(input.minutes.map((data) => [data.minute, data]));

  const counts = counterDeltas(input.minutes);

  const start = Math.floor(input.from.getTime() / MINUTE) * MINUTE;

  // Context in force, advanced as the minutes go by.
  const values = new Map<string, string | number>();

  let nextChange = 0;

  const result: Minute[] = [];

  // Minutes before the range only set the last state.
  const firstAt = Math.min(start, input.minutes[0]?.minute ?? start);

  const states = statesOf(input, counts, firstAt);

  for (const [index, state] of states.entries()) {
    const at = firstAt + index * MINUTE;

    const data = byMinute.get(at);

    if (at < start) {
      continue;
    }
    for (let change = input.context[nextChange]; change && change.at.getTime() <= at;) {
      if (change.value === null) {
        values.delete(change.key);
      } else {
        values.set(change.key, change.value);
      }
      change = input.context[++nextChange];
    }
    const countsPerUnit = Number(values.get(oeeContextKeys.countsPerUnit) ?? 1) || 1;

    const idealRate = values.get(oeeContextKeys.idealRate);

    const labels = new Map<string, string>();

    for (const [key, value] of values) {
      if (typeof value === 'string') {
        labels.set(key, value);
      }
    }
    const counted = data && input.rule.kind === 'changes' ? (counts.get(at) ?? 0) / countsPerUnit : 0;

    result.push({
      at,
      state,
      units: input.output
        ? (input.output.get(at) ?? 0) / (input.outputInCounts ? countsPerUnit : 1)
        : counted,
      ideal: typeof idealRate === 'number' ? idealRate / 60 : null,
      shift: !input.shifts || input.shifts.some((window) => covers(window.from, window.to, at)),
      labels,
    });
  }

  return result;
}

/** Contiguous runs of minutes that share a key. */
function runs<T>(minutes: Minute[], keyOf: (minute: Minute) => T) {
  const out: { key: T; from: number; to: number }[] = [];

  for (const minute of minutes) {
    const key = keyOf(minute);

    const last = out.at(-1);

    if (last && last.key === key && last.to === minute.at) {
      last.to = minute.at + MINUTE;
    } else {
      out.push({ key, from: minute.at, to: minute.at + MINUTE });
    }
  }

  return out;
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

const sum = (minutes: Minute[], pick: (minute: Minute) => number) =>
  minutes.reduce((total, minute) => total + pick(minute), 0);

export function buildActivity(input: ActivityInput): Omit<Activity, 'has_rule' | 'rejects_by_reason'> {
  const minutes = classify(input);

  // Nothing at all means it could not be worked out (no item, or no size on it), which is not zero.
  const hasOutput = input.output ? input.output.size > 0 : input.rule.kind === 'changes';

  const seconds = (state: DeviceState) => minutes.filter((minute) => minute.state === state).length * 60;

  const planned = minutes.filter((minute) => minute.shift);

  const plannedRunning = planned.filter((minute) => minute.state === 'running');

  const produced = sum(plannedRunning, (minute) => minute.units);

  const { rejected } = input;

  // Stops are sorted and don't overlap, so one pointer finds the stop of each minute.
  let nextStop = 0;

  const stopAt = (at: number) => {
    while ((input.stops[nextStop]?.ends_at.getTime() ?? Infinity) <= at) {
      nextStop++;
    }
    const stop = input.stops[nextStop];

    return stop && covers(stop.starts_at, stop.ends_at, at) ? stop : undefined;
  };

  const losses = new Map<string, number>();

  for (const minute of planned) {
    if (minute.state !== 'running') {
      const reason = stopAt(minute.at)?.reason ?? 'No reason';

      losses.set(reason, (losses.get(reason) ?? 0) + 60);
    }
  }

  const stops = runs(planned, (minute) => (minute.state === 'running' ? null : minute.state))
    .filter((run) => run.key !== null && run.to - run.from >= MIN_STOP_MS)
    .map((run) => ({
      state: run.key as 'idle' | 'off',
      from: new Date(run.from),
      to: new Date(run.to),
      stop:
        input.stops.find((stop) => stop.starts_at.getTime() < run.to && stop.ends_at.getTime() > run.from) ??
        null,
    }));

  // Performance only counts minutes that have an ideal rate.
  const rated = plannedRunning.filter((minute) => minute.ideal !== null);

  const availability = ratio(plannedRunning.length, planned.length);

  const performance = hasOutput
    ? ratio(
        sum(rated, (minute) => minute.units),
        sum(rated, (minute) => minute.ideal ?? 0),
      )
    : null;

  const quality =
    hasOutput && rejected !== null && produced > 0 ? Math.max(0, produced - rejected) / produced : null;

  // Running time and output per value of each text key seen in the range.
  const labelOf = new Map(input.context.map((change) => [change.key, change.label]));

  const textKeys = [
    ...new Set(
      input.context.filter((change) => typeof change.value === 'string').map((change) => change.key),
    ),
  ];

  // Overtime counts here: pieces made after the shift still belong to whoever made them.
  const allRunning = minutes.filter((minute) => minute.state === 'running');

  const byContext = textKeys.flatMap((key) => {
    const rows = new Map<string, { running: number; produced: number }>();

    for (const minute of allRunning) {
      const value = minute.labels.get(key) ?? 'Not set';

      const row = rows.get(value) ?? { running: 0, produced: 0 };

      row.running += 60;
      row.produced += minute.units;
      rows.set(value, row);
    }

    return [...rows].map(([value, row]) => ({
      key,
      label: labelOf.get(key) ?? key,
      value,
      running: row.running,
      produced: hasOutput ? round(row.produced) : null,
      rejected: 0,
    }));
  });

  return {
    from: input.from,
    to: input.to,
    periods: runs(minutes, (minute) => minute.state).map((run) => ({
      state: run.key,
      from: new Date(run.from),
      to: new Date(run.to),
    })),
    totals: {
      running: seconds('running'),
      idle: seconds('idle'),
      off: seconds('off'),
      planned: planned.length * 60,
    },
    produced: hasOutput ? round(produced) : null,
    made: hasOutput ? round(sum(minutes, (minute) => minute.units)) : null,
    rejected: rejected === null ? null : round(rejected),
    oee: {
      availability,
      performance,
      quality,
      oee:
        // Without rejects, quality counts as 100%.
        availability !== null && performance !== null ? availability * performance * (quality ?? 1) : null,
    },
    stops,
    losses: [...losses].map(([reason, seconds]) => ({ reason, seconds })),
    by_context: byContext,
  };
}
