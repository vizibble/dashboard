import { describe, expect, test } from 'bun:test';

import { correlation, findUnusual, strengthOf, type Bucket } from '@/mcp/core/analysis';

const HOUR = 3_600_000;

const series = (values: (number | null)[]): Bucket[] =>
  values.map((value, index) => ({ t: new Date(index * HOUR), value, min: value, max: value }));

/** Gentle repeating variation around 50. */
const normal = (count: number) => Array.from({ length: count }, (_, i) => 50 + [0, 1, -1, 2, -2][i % 5]!);

const kinds = (values: (number | null)[]) => findUnusual(series(values), HOUR).map((f) => f.kind);

describe('findUnusual', () => {
  test('finds nothing in ordinary variation or a constant', () => {
    expect(kinds(normal(60))).toEqual([]);
    expect(kinds(Array(60).fill(7))).toEqual([]);
    expect(kinds(Array(60).fill(0))).toEqual([]);
  });

  test('finds a high spell once, with its peak', () => {
    const values = normal(60);
    values[30] = 90;
    values[31] = 95;
    const [found, ...rest] = findUnusual(series(values), HOUR);
    expect(rest).toEqual([]);
    expect(found).toMatchObject({
      kind: 'high',
      value: 95,
      from: new Date(30 * HOUR),
      to: new Date(32 * HOUR),
    });
  });

  test('sees a short peak hidden inside a bucket average', () => {
    const buckets = series(normal(60));
    buckets[10]!.max = 95;
    expect(findUnusual(buckets, HOUR)[0]).toMatchObject({ kind: 'high', value: 95 });
  });

  test('finds a low spell', () => {
    const values = normal(60);
    values[20] = 5;
    expect(kinds(values)).toEqual(['low']);
  });

  test('finds silences, but not missing data before the first reading', () => {
    expect(kinds([null, null, null, null, ...normal(20)])).toEqual([]);
    expect(kinds([...normal(20), null, null, null, null])).toEqual(['gap']);
  });

  test('a slow reporter is not silent', () => {
    expect(kinds(normal(20).flatMap((v) => [v, null, null, null]))).toEqual([]);
  });

  test('finds a level change', () => {
    expect(kinds([...normal(30), ...normal(30).map((v) => v + 15)])).toContain('level_change');
  });

  test('finds a stuck value on a metric that otherwise moves', () => {
    const found = findUnusual(series([...normal(40), ...Array(14).fill(51), ...normal(40)]), HOUR);
    expect(found.map((f) => f.kind)).toContain('stuck');
  });

  test('does not call an idle device at zero stuck', () => {
    expect(kinds([...normal(40), ...Array(14).fill(0), ...normal(40)])).not.toContain('stuck');
  });

  test('says nothing about too little data', () => {
    expect(kinds([1, 2, 900])).toEqual([]);
  });
});

describe('correlation', () => {
  test('measures direction and slope', () => {
    const up = correlation([1, 2, 3, 4].map((x) => ({ x, y: 2 * x + 1 })));
    expect(up?.r).toBeCloseTo(1);
    expect(up?.slope).toBeCloseTo(2);
    expect(correlation([1, 2, 3].map((x) => ({ x, y: -x })))?.r).toBeCloseTo(-1);
  });

  test('is null when one side never changes or there is no data', () => {
    expect(correlation([1, 2, 3].map((x) => ({ x, y: 5 })))).toBeNull();
    expect(correlation([])).toBeNull();
  });

  test('is worded without claiming a cause', () => {
    expect(strengthOf(0.9)).toBe('strongly move together');
    expect(strengthOf(-0.5)).toBe('loosely move in opposite directions');
    expect(strengthOf(0.1)).toBe('little or no link');
  });
});
