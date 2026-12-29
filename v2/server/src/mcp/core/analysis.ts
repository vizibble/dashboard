import { mean, median, round } from '@/mcp/core/math';

/**
 * Pattern finding over bucketed readings. Works on any numeric metric: it only knows values and
 * times, never what the device is. Pure and deterministic, so answers rest on code.
 */

/** One time bucket. `value: null` means no readings, which is never zero. */
export type Bucket = { t: Date; value: number | null; min: number | null; max: number | null };

export type Finding = {
  kind: 'high' | 'low' | 'level_change' | 'stuck' | 'gap';
  from: Date;
  to: Date;
  /** Extreme value, flat value, or level after a change. */
  value?: number;
  usual?: number;
  /** How far from usual, in typical variations. Orders findings; not a probability. */
  severity: number;
};

/** Typical variations from usual before a value counts as unusual. */
const UNUSUAL = 6;

const LEVEL_CHANGE = 3;

const MIN_BUCKETS = 12;

const MIN_GAP_BUCKETS = 3;

const MIN_STUCK_BUCKETS = 12;

/** Typical distance from the middle; survives the very outliers being looked for. */
function spreadOf(values: number[], middle: number) {
  const distances = values.map((value) => Math.abs(value - middle));

  // Mostly one value (an idle device at zero) has a median distance of 0, so use the mean instead.
  return (median(distances) ?? 0) * 1.4826 || (mean(distances) ?? 0) * 1.2533;
}

/** Joins neighbouring buckets that pass `test` into [first, last] index ranges. */
function stretches<T>(items: T[], test: (item: T, index: number) => boolean) {
  const out: [number, number][] = [];

  items.forEach((item, index) => {
    if (!test(item, index)) {
      return;
    }
    const last = out.at(-1);

    if (last?.[1] === index - 1) {
      last[1] = index;
    } else {
      out.push([index, index]);
    }
  });

  return out;
}

/** High and low spells, level changes, flat-lined values and silences, most severe first. */
export function findUnusual(buckets: Bucket[], bucketMs: number): Finding[] {
  const findings: Finding[] = [];

  const at = (index: number) => buckets[index]?.t ?? new Date(0);

  const endOf = (index: number) => new Date(at(index).getTime() + bucketMs);

  const firstData = buckets.findIndex((bucket) => bucket.value !== null);

  // A device that reports less often than the bucket is slow, not silent.
  const withData = buckets.flatMap((bucket, index) => (bucket.value === null ? [] : [index]));

  const usualStep = median(withData.slice(1).map((index, i) => index - (withData[i] ?? index))) ?? 1;

  const minGap = Math.max(MIN_GAP_BUCKETS, 3 * usualStep);

  for (const [start, end] of stretches(
    buckets,
    (bucket, index) => firstData >= 0 && index > firstData && bucket.value === null,
  )) {
    const length = end - start + 1;

    if (length >= minGap) {
      findings.push({ kind: 'gap', from: at(start), to: endOf(end), severity: length });
    }
  }

  const values = buckets.flatMap((bucket) => (bucket.value === null ? [] : [bucket.value]));

  const usual = median(values);

  if (usual === null || values.length < MIN_BUCKETS) {
    return findings;
  }
  const spread = spreadOf(values, usual);

  // A perfectly constant series has nothing to compare against.
  if (spread > 0) {
    const distance = (value: number | null) => (value === null ? 0 : (value - usual) / spread);

    for (const kind of ['high', 'low'] as const) {
      const sign = kind === 'high' ? 1 : -1;

      const extreme = (bucket: Bucket) => (kind === 'high' ? bucket.max : bucket.min) ?? bucket.value;

      for (const [start, end] of stretches(buckets, (b) => sign * distance(extreme(b)) >= UNUSUAL)) {
        const worst = buckets
          .slice(start, end + 1)
          .map(extreme)
          .reduce<number>((a, b) => (b !== null && sign * b > sign * a ? b : a), -sign * Infinity);

        findings.push({
          kind,
          from: at(start),
          to: endOf(end),
          value: round(worst),
          usual: round(usual),
          severity: round(Math.abs(distance(worst)), 1),
        });
      }
    }

    const third = Math.floor(values.length / 3);

    const before = values.slice(0, third);

    const after = values.slice(-third);

    const levelBefore = median(before) ?? 0;

    const levelAfter = median(after) ?? 0;

    // Compared with the variation inside each end, so an ordinary up-and-down cycle doesn't count.
    const within = Math.max(spreadOf(before, levelBefore), spreadOf(after, levelAfter));

    const moved = Math.abs(levelAfter - levelBefore);

    if (moved > 0 && moved >= LEVEL_CHANGE * within) {
      findings.push({
        kind: 'level_change',
        from: at(firstData),
        to: endOf(buckets.length - 1),
        value: round(levelAfter),
        usual: round(levelBefore),
        severity: round(within > 0 ? moved / within : UNUSUAL, 1),
      });
    }
  }

  // Exactly the same non-zero value for a long time, on a metric that otherwise moves.
  if (new Set(values).size > 1) {
    let start = 0;

    const flat = (bucket: Bucket) =>
      bucket.value !== null && bucket.value !== 0 && bucket.min === bucket.max && bucket.min !== null;

    buckets.forEach((bucket, index) => {
      if (index > 0 && (!flat(bucket) || bucket.max !== buckets[start]?.max)) {
        start = index;
      }
      const next = buckets[index + 1];

      const ends = !next || !flat(next) || next.max !== bucket.max;

      if (flat(bucket) && ends && index - start + 1 >= MIN_STUCK_BUCKETS) {
        findings.push({
          kind: 'stuck',
          from: at(start),
          to: endOf(index),
          value: round(bucket.max ?? 0),
          severity: index - start + 1,
        });
      }
    });
  }

  return findings.sort((a, b) => b.severity - a.severity);
}

/** Pearson correlation and the best-fit slope of y per unit of x; null when either never changes. */
export function correlation(pairs: { x: number; y: number }[]) {
  const meanX = mean(pairs.map((pair) => pair.x));

  const meanY = mean(pairs.map((pair) => pair.y));

  if (meanX === null || meanY === null) {
    return null;
  }
  let xx = 0;

  let yy = 0;

  let xy = 0;

  for (const { x, y } of pairs) {
    xx += (x - meanX) ** 2;
    yy += (y - meanY) ** 2;
    xy += (x - meanX) * (y - meanY);
  }

  return xx > 0 && yy > 0 ? { r: xy / Math.sqrt(xx * yy), slope: xy / xx } : null;
}

export function strengthOf(r: number) {
  const size = Math.abs(r);

  if (size < 0.3) {
    return 'little or no link';
  }
  const direction = r > 0 ? 'move together' : 'move in opposite directions';

  return `${size >= 0.7 ? 'strongly' : 'loosely'} ${direction}`;
}
