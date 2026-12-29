import { describe, expect, test } from 'bun:test';

import { combine, previousWindow, windowsOf, type Totals } from '@/mcp/modules/activity/compare';

const activity = (over: Partial<Totals>): Totals => ({
  totals: { running: 3600, idle: 0, off: 0, planned: 3600 },
  produced: null,
  rejected: null,
  oee: { availability: 1, performance: null, quality: null, oee: null },
  losses: [],
  ...over,
});

describe('combine', () => {
  test('weights percentages by the time and output behind them', () => {
    const total = combine([
      activity({
        totals: { running: 3600, idle: 0, off: 0, planned: 3600 },
        produced: 100,
        rejected: 0,
        oee: { availability: 1, performance: 1, quality: 1, oee: 1 },
      }),
      activity({
        totals: { running: 9 * 1800, idle: 9 * 1800, off: 0, planned: 9 * 3600 },
        produced: 300,
        rejected: 40,
        oee: { availability: 0.5, performance: 0.5, quality: 260 / 300, oee: 0.2 },
      }),
    ]);
    expect(total.availability_percent).toBe(55);
    // 400 made where 100 + 600 were possible.
    expect(total.performance_percent).toBe(57.1);
    expect(total.quality_percent).toBe(90);
    expect(total.oee_percent).toBe(28.3);
  });

  test('missing output and rejects stay missing, not zero', () => {
    expect(combine([activity({})])).toMatchObject({ produced: null, rejected: null, oee_percent: null });
  });

  test('adds up losses by reason', () => {
    const loss = (reason: string, seconds: number) => activity({ losses: [{ reason, seconds }] });
    expect(combine([loss('Power', 3600), loss('Setup', 7200), loss('Power', 7200)]).top_losses).toEqual([
      { reason: 'Power', hours: 3 },
      { reason: 'Setup', hours: 2 },
    ]);
  });
});

test('today is compared with the same hours yesterday', () => {
  const window = previousWindow('today', new Date('2026-05-10T00:00Z'), new Date('2026-05-10T09:00Z'));
  expect(window).toEqual({ from: new Date('2026-05-09T00:00Z'), to: new Date('2026-05-09T09:00Z') });
});

describe('windowsOf', () => {
  const settings = {
    timezone: 'Asia/Kolkata',
    day_start: '06:00',
    shifts: [
      { name: 'Day', start: '06:00', end: '18:00' },
      { name: 'Night', start: '18:00', end: '06:00' },
    ],
  };
  // 10 May, 04:00 in India: still the production day of 9 May.
  const now = new Date('2026-05-09T22:30:00Z');

  test('days follow the production day and stop at now', () => {
    expect(windowsOf('day', 2, settings, now)).toEqual([
      { group: '2026-05-08', from: new Date('2026-05-08T00:30Z'), to: new Date('2026-05-09T00:30Z') },
      { group: '2026-05-09', from: new Date('2026-05-09T00:30Z'), to: now },
    ]);
  });

  test('a night shift crosses midnight', () => {
    expect(windowsOf('shift', 1, settings, now)).toEqual([
      { group: 'Day', from: new Date('2026-05-09T00:30Z'), to: new Date('2026-05-09T12:30Z') },
      { group: 'Night', from: new Date('2026-05-09T12:30Z'), to: now },
    ]);
  });
});
