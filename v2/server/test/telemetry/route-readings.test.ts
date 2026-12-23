import { describe, expect, test } from 'bun:test';

import { type DeviceRouting, latestInputs, routeReadings } from '@/lib/telemetry/route-readings';

const reading = (metric_key: string, value_numeric: number) => ({
  metric_key,
  timestamp: '2026-12-18T10:00:00Z',
  value_numeric,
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

describe('routeReadings', () => {
  test('every reading goes to the device under the name the device sends', () => {
    const { byDevice, skipped } = routeReadings([reading('count', 40), reading('temp', 21.5)], routing);

    expect(skipped).toBe(0);
    expect(byDevice.get('M4')?.map((r) => [r.metricKey, r.valueNumeric])).toEqual([
      ['count', '40'],
      ['temp', '21.5'],
    ]);
  });

  test('skips unknown metrics and wrong types but keeps the rest of the batch', () => {
    const { byDevice, skipped, problems } = routeReadings(
      [reading('humidity', 50), reading('count', 2.5), reading('count', 3)],
      routing,
    );

    expect(skipped).toBe(2);
    expect([...problems.keys()]).toEqual(['humidity']);
    expect(byDevice.get('M4')?.map((r) => r.valueNumeric)).toEqual(['3']);
  });
});

describe('latestInputs', () => {
  test('keeps the newest value per input with its problem, and caps new input names', () => {
    const later = { ...reading('in1', 9), timestamp: '2026-12-18T10:05:00Z' };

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
