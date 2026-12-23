import { describe, expect, test } from 'bun:test';

import { withCalculated } from '@/lib/telemetry/route-readings';

const at = new Date('2026-01-01T00:00:00Z');

const row = (metricKey: string, value: number, timestamp = at) => ({
  metricKey,
  timestamp,
  valueNumeric: String(value),
  valueText: null,
  valueBoolean: null,
});

describe('withCalculated', () => {
  test('adds a value where every input was sent at that time', () => {
    const rows = withCalculated(
      [row('temperature', 10)],
      [{ key: 'fahrenheit', formula: 'temperature * 1.8 + 32' }],
    );

    expect(rows.find((r) => r.metricKey === 'fahrenheit')?.valueNumeric).toBe('50');
  });

  test('skips a timestamp missing an input', () => {
    const rows = withCalculated(
      [row('a', 1), row('b', 2, new Date('2026-01-01T00:01:00Z'))],
      [{ key: 'sum', formula: 'a + b' }],
    );

    expect(rows.some((r) => r.metricKey === 'sum')).toBe(false);
  });
});
