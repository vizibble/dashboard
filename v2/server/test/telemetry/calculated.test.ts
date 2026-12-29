import { describe, expect, test } from 'bun:test';

import { calculate } from '@/lib/telemetry/calculate';

const reading = (key: string, value: number, at = 0) => ({ key, value, at });

const none = new Map<string, number>();

describe('calculate', () => {
  test('works out a value where every input was sent at that time', () => {
    const fields = [{ key: 'fahrenheit', formula: 'temperature * 1.8 + 32' }];

    expect(calculate(fields, [reading('temperature', 10)], [], none)).toEqual([
      { key: 'fahrenheit', value: 50, at: 0 },
    ]);
  });

  test('skips a moment missing an input', () => {
    const fields = [{ key: 'sum', formula: 'a + b' }];

    expect(calculate(fields, [reading('a', 1), reading('b', 2, 60_000)], [], none)).toEqual([]);
  });

  test('uses the job value in force at each reading', () => {
    const fields = [{ key: 'kg', formula: 'count / kg_size' }];

    const context = [
      { key: 'kg_size', at: 0, value: 90 },
      { key: 'kg_size', at: 100, value: 45 },
    ];

    const rows = calculate(fields, [reading('count', 90, 50), reading('count', 90, 150)], context, none);

    expect(rows.map((row) => row.value)).toEqual([1, 2]);
  });
});
