/**
 * Exact arithmetic and statistics for the analysis tools. Everything here is deterministic and
 * pure, so figures reach people from code, never from a model's mental arithmetic.
 */

export const round = (value: number, decimals = 3) => {
  const factor = 10 ** decimals;

  return Math.round(value * factor) / factor;
};

export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

export const mean = (values: number[]) => (values.length > 0 ? sum(values) / values.length : null);

/** Linear-interpolated percentile, p in 0..100. */
export function percentile(values: number[], p: number) {
  if (values.length === 0) {
    return null;
  }

  const sorted = [...values].sort((a, b) => a - b);

  const rank = (Math.min(Math.max(p, 0), 100) / 100) * (sorted.length - 1);

  const low = Math.floor(rank);

  const high = Math.ceil(rank);

  const lowValue = sorted[low] ?? 0;

  const highValue = sorted[high] ?? lowValue;

  return lowValue + (highValue - lowValue) * (rank - low);
}

export const median = (values: number[]) => percentile(values, 50);

/** Population standard deviation. */
export function stddev(values: number[]) {
  const average = mean(values);

  if (average === null) {
    return null;
  }

  return Math.sqrt(sum(values.map((value) => (value - average) ** 2)) / values.length);
}

/** Least-squares slope in units per hour for points with a timestamp in milliseconds. */
export function slopePerHour(points: { t: number; value: number }[]) {
  if (points.length < 2) {
    return null;
  }

  const hours = points.map((point) => point.t / 3_600_000);

  const meanT = sum(hours) / hours.length;

  const meanV = sum(points.map((point) => point.value)) / points.length;

  let numerator = 0;

  let denominator = 0;

  points.forEach((point, index) => {
    const dt = (hours[index] ?? 0) - meanT;

    numerator += dt * (point.value - meanV);
    denominator += dt * dt;
  });

  return denominator === 0 ? null : numerator / denominator;
}

export type Condition = { operator: 'above' | 'below' | 'at_or_above' | 'at_or_below'; value: number };

export function holds(value: number, condition: Condition) {
  switch (condition.operator) {
    case 'above':
      return value > condition.value;
    case 'below':
      return value < condition.value;
    case 'at_or_above':
      return value >= condition.value;
    default:
      return value <= condition.value;
  }
}

// Units. Only conversions that are exact; anything else is refused rather than guessed.

const linear: Record<string, { family: string; toBase: number }> = {
  w: { family: 'power', toBase: 1 },
  kw: { family: 'power', toBase: 1000 },
  mw: { family: 'power', toBase: 1_000_000 },
  wh: { family: 'energy', toBase: 1 },
  kwh: { family: 'energy', toBase: 1000 },
  mwh: { family: 'energy', toBase: 1_000_000 },
  pa: { family: 'pressure', toBase: 1 },
  kpa: { family: 'pressure', toBase: 1000 },
  bar: { family: 'pressure', toBase: 100_000 },
  psi: { family: 'pressure', toBase: 6894.757293168 },
  'm/s': { family: 'speed', toBase: 1 },
  'km/h': { family: 'speed', toBase: 1 / 3.6 },
  mm: { family: 'length', toBase: 0.001 },
  cm: { family: 'length', toBase: 0.01 },
  m: { family: 'length', toBase: 1 },
  km: { family: 'length', toBase: 1000 },
  s: { family: 'time', toBase: 1 },
  min: { family: 'time', toBase: 60 },
  h: { family: 'time', toBase: 3600 },
  l: { family: 'volume', toBase: 1 },
  m3: { family: 'volume', toBase: 1000 },
};

const temperatureToCelsius: Record<string, (value: number) => number> = {
  c: (value) => value,
  f: (value) => ((value - 32) * 5) / 9,
  k: (value) => value - 273.15,
};

const temperatureFromCelsius: Record<string, (value: number) => number> = {
  c: (value) => value,
  f: (value) => (value * 9) / 5 + 32,
  k: (value) => value + 273.15,
};

const normaliseUnit = (unit: string) =>
  unit
    .trim()
    .toLowerCase()
    .replace(/^°/, '')
    .replace('m³', 'm3')
    .replace('litre', 'l')
    .replace('liters', 'l');

/** Converts between units of the same kind, or returns null when they aren't comparable. */
export function convertUnit(value: number, fromUnit: string, toUnit: string) {
  const from = normaliseUnit(fromUnit);

  const to = normaliseUnit(toUnit);

  const toCelsius = temperatureToCelsius[from];

  const fromCelsius = temperatureFromCelsius[to];

  if (toCelsius && fromCelsius) {
    return fromCelsius(toCelsius(value));
  }

  const source = linear[from];

  const target = linear[to];

  if (!source || !target || source.family !== target.family) {
    return null;
  }

  return (value * source.toBase) / target.toBase;
}
