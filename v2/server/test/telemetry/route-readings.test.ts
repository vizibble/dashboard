import { describe, expect, test } from 'bun:test';

import {
  type DeviceRouting,
  latestInputs,
  routeReadings,
  splitEntries,
} from '@/lib/telemetry/route-readings';
import { ingestTelemetrySchema } from '@vizibble/shared/telemetry';

const reading = (key: string, value: number | string | boolean | null) => ({
  key,
  at: new Date('2026-12-18T10:00:00Z'),
  value,
});

// One ESP on device M4: every reading goes to M4 under the name the device sends.
const routing: DeviceRouting = {
  deviceId: 'M4',
  metricTypes: new Map([
    [
      'M4',
      new Map([
        ['count', 'integer'],
        ['temp', 'number'],
      ] as const),
    ],
  ]),
};

describe('ingestTelemetrySchema', () => {
  const at = '2026-12-18T10:00:00Z';

  const accepts = (body: unknown) => ingestTelemetrySchema.safeParse(body).success;

  test('accepts readings only, context only and floats with many decimals', () => {
    expect(accepts([{ at, values: { temp: 0.1 + 0.2 } }])).toBe(true);
    expect(accepts([{ at, values: { operator: null } }])).toBe(true);
  });

  test('refuses empty batches, a missing time, over 500 values and the old format', () => {
    const many = Object.fromEntries(Array.from({ length: 251 }, (_, i) => [`k${i}`, i]));

    expect(accepts([])).toBe(false);
    expect(accepts([{ at, values: {} }])).toBe(false);
    expect(accepts([{ values: { temp: 1 } }])).toBe(false);
    expect(
      accepts([
        { at, values: many },
        { at, values: many },
      ]),
    ).toBe(false);
    expect(accepts({ readings: [{ metric_key: 'temp', timestamp: at, value_numeric: 1 }] })).toBe(false);
  });
});

describe('splitEntries', () => {
  test('sorts values by the template and skips unusable context', () => {
    const at = '2026-12-18T10:00:00Z';

    const { readings, context, skippedContext } = splitEntries(
      [{ at, values: { temp: 21.5, operator: 'Ravi', grade: true, target: null } }],
      new Set(['operator', 'grade', 'target']),
    );

    expect(readings).toEqual([reading('temp', 21.5)]);
    expect(context.map(({ key, value }) => [key, value])).toEqual([
      ['operator', 'Ravi'],
      ['target', null],
    ]);
    expect(skippedContext).toEqual(['grade']);
  });
});

describe('routeReadings', () => {
  test('every reading goes to the device under the name the device sends', () => {
    const { byDevice, skipped } = routeReadings([reading('count', 40), reading('temp', 21.5)], routing);

    expect(skipped).toBe(0);
    expect(byDevice.get('M4')?.map((r) => [r.metricKey, r.valueNumeric])).toEqual([
      ['count', 40],
      ['temp', 21.5],
    ]);
  });

  test('skips unknown metrics and wrong types but keeps the rest of the batch', () => {
    const { byDevice, skipped, problems } = routeReadings(
      [reading('humidity', 50), reading('temp', null), reading('count', 2.5), reading('count', 3)],
      routing,
    );

    expect(skipped).toBe(3);
    expect([...problems.keys()]).toEqual(['humidity', 'temp']);
    expect(byDevice.get('M4')?.map((r) => r.valueNumeric)).toEqual([3]);
  });
});

describe('latestInputs', () => {
  test('leaves out empty values', () => {
    expect(latestInputs([reading('in1', null)], new Map(), [])).toEqual([]);
  });

  test('keeps the newest value per input with its problem, and caps new input names', () => {
    const later = { ...reading('in1', 9), at: new Date('2026-12-18T10:05:00Z') };

    const inputs = latestInputs([later, reading('in1', 1), reading('in2', 2)], new Map([['in2', 'x']]), []);

    const in1 = inputs.find((input) => input.name === 'in1');

    expect([in1?.valueNumeric, in1?.at.toISOString(), in1?.problem]).toEqual([
      9,
      '2026-12-18T10:05:00.000Z',
      null,
    ]);
    expect(inputs.find((input) => input.name === 'in2')?.problem).toBe('x');

    const full = Array.from({ length: 64 }, (_, i) => `k${i}`);

    expect(
      latestInputs([reading('new', 1), reading('k0', 1)], new Map(), full).map((input) => input.name),
    ).toEqual(['k0']);
  });
});
