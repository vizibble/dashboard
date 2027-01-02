import { describe, expect, test } from 'bun:test';

import { buildActivity, type ContextChangeInput } from '@/lib/activity/build-activity';

const at = (time: string) => new Date(`2026-12-18T${time}:00Z`);

const minute = (time: string, first: number, last: number) => ({
  minute: at(time).getTime(),
  first,
  last,
  avg: (first + last) / 2,
});

const change = (key: string, time: string, value: string | number | null): ContextChangeInput => ({
  key,
  label: key,
  at: at(time),
  value,
});

const stop = (reason: string, from: string, to: string) => ({
  id: `${reason}-${from}`,
  values: [],
  reason,
  starts_at: at(from),
  ends_at: at(to),
  note: null,
});

describe('buildActivity', () => {
  test('per-report counts are divided by counts per unit', () => {
    const { produced, oee } = buildActivity({
      from: at('10:00'),
      to: at('10:02'),
      rule: { kind: 'above', threshold: 0, offAfterMs: 180_000 },
      minutes: [minute('10:00', 4, 4), minute('10:01', 4, 4)],
      output: new Map([
        [at('10:00').getTime(), 4],
        [at('10:01').getTime(), 4],
      ]),
      outputInCounts: true,
      rejected: null,
      shifts: null,
      context: [change('counts_per_unit', '09:00', 2), change('ideal_rate', '09:00', 120)],
      stops: [],
    });

    expect(produced).toBe(4);
    expect(oee.performance).toBe(1);
  });

  test('a pause shorter than idle-after is running, a longer one is idle from its start', () => {
    const { periods } = buildActivity({
      from: at('10:00'),
      to: at('10:07'),
      rule: { kind: 'above', threshold: 0, offAfterMs: 180_000, idleAfterMs: 120_000 },
      minutes: ['5', '0', '5', '0', '0', '0', '5'].map((value, i) =>
        minute(`10:0${i}`, Number(value), Number(value)),
      ),
      output: null,
      rejected: null,
      shifts: null,
      context: [],
      stops: [],
    });

    expect(periods.map((p) => [p.state, p.from.toISOString().slice(11, 16)])).toEqual([
      ['running', '10:00'],
      ['idle', '10:03'],
      ['running', '10:06'],
    ]);
  });

  test('every stop in shift time lowers availability, whatever its reason', () => {
    const { oee } = buildActivity({
      from: at('10:00'),
      to: at('10:04'),
      rule: { kind: 'changes', threshold: null, offAfterMs: 180_000 },
      minutes: [minute('10:00', 0, 5), minute('10:01', 5, 9), minute('10:02', 9, 9), minute('10:03', 9, 9)],
      output: null,
      rejected: null,
      shifts: null,
      context: [],
      stops: [stop('Lunch', '10:02', '10:04')],
    });

    expect(oee.availability).toBe(0.5);
  });

  // Counter 100 → 110 in two minutes, a one-minute reporting gap, then it stops and the data ends.
  const activity = buildActivity({
    from: at('10:00'),
    to: at('10:20'),
    rule: { kind: 'changes', threshold: null, offAfterMs: 180_000 },
    minutes: [
      minute('09:59', 100, 100),
      minute('10:00', 100, 105),
      minute('10:01', 105, 110),
      minute('10:03', 110, 110),
    ],
    output: null,
    rejected: null,
    shifts: null,
    context: [
      change('item', '09:00', 'A'),
      change('operator', '09:00', 'Ramesh'),
      change('ideal_rate', '09:00', 600),
      change('item', '10:01', 'B'),
    ],
    stops: [stop('Power cut', '10:06', '10:20')],
  });

  test('running while the counter moves, idle when it stops, off 3 minutes after data ends', () => {
    expect(activity.periods.map((p) => [p.state, p.from.toISOString().slice(11, 16)])).toEqual([
      ['running', '10:00'],
      ['idle', '10:03'],
      ['off', '10:06'],
    ]);
    expect(activity.totals).toEqual({ running: 180, idle: 180, off: 840, planned: 1200 });
  });

  test('OEE from running time and counter increase against the ideal rate in context', () => {
    expect(activity.produced).toBe(10);
    expect(activity.rejected).toBeNull();
    expect(activity.oee.availability).toBeCloseTo(0.15);
    expect(activity.oee.performance).toBeCloseTo(10 / 30);
    // No rejects: quality is unknown and OEE counts it as 100%.
    expect(activity.oee.quality).toBeNull();
    expect(activity.oee.oee).toBeCloseTo(0.15 * (10 / 30));
  });

  test('long stops carry their recorded reason; time lost is split by reason', () => {
    expect(activity.stops.map((s) => [s.state, s.stop?.reason ?? null])).toEqual([['off', 'Power cut']]);
    expect(activity.losses).toEqual([
      { reason: 'No reason', seconds: 180 },
      { reason: 'Power cut', seconds: 840 },
    ]);
  });

  test('output is split by each text context value in force', () => {
    expect(activity.by_context).toEqual([
      { key: 'item', label: 'item', value: 'A', running: 60, produced: 5, rejected: 0 },
      { key: 'item', label: 'item', value: 'B', running: 120, produced: 5, rejected: 0 },
      { key: 'operator', label: 'operator', value: 'Ramesh', running: 180, produced: 10, rejected: 0 },
    ]);
  });

  test('counts per unit, rejects, a stop and shifts', () => {
    // 12 strokes make 1 piece; it runs 10:00–10:10, then a tea break 10:10–10:20
    // inside a 10:00–10:30 shift.
    const shifted = buildActivity({
      from: at('10:00'),
      to: at('10:30'),
      rule: { kind: 'changes', threshold: null, offAfterMs: 180_000 },
      minutes: Array.from({ length: 10 }, (_, i) =>
        minute(`10:${String(i).padStart(2, '0')}`, i * 120, (i + 1) * 120),
      ),
      output: null,
      rejected: 10,
      shifts: [{ from: at('10:00'), to: at('10:30') }],
      context: [change('counts_per_unit', '09:00', 12), change('ideal_rate', '09:00', 60)],
      stops: [stop('Tea break', '10:10', '10:20')],
    });

    expect(shifted.produced).toBe(100);
    expect(shifted.rejected).toBe(10);
    // 30 shift minutes; 12 running (the last state holds 2 minutes after data ends).
    expect(shifted.totals.planned).toBe(1800);
    expect(shifted.oee.availability).toBeCloseTo(12 / 30);
    expect(shifted.oee.performance).toBeCloseTo(100 / 12);
    expect(shifted.oee.quality).toBeCloseTo(0.9);
    // The last state holds for 2 minutes after data ends (slow reporting),
    // so 8 of the 10 break minutes are stopped.
    expect(shifted.losses.find((loss) => loss.reason === 'Tea break')).toEqual({
      reason: 'Tea break',
      seconds: 480,
    });
  });

  test('a cleared key stops counting from that minute', () => {
    const cleared = buildActivity({
      from: at('10:00'),
      to: at('10:02'),
      rule: { kind: 'changes', threshold: null, offAfterMs: 180_000 },
      minutes: [minute('10:00', 0, 1), minute('10:01', 1, 2)],
      output: null,
      rejected: null,
      shifts: null,
      context: [change('operator', '09:00', 'Ravi'), change('operator', '10:01', null)],
      stops: [],
    });

    expect(cleared.by_context).toEqual([
      { key: 'operator', label: 'operator', value: 'Ravi', running: 60, produced: 1, rejected: 0 },
      { key: 'operator', label: 'operator', value: 'Not set', running: 60, produced: 1, rejected: 0 },
    ]);
  });
});
