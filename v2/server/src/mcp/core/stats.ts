type Counter = { count: number; lastReset: number };

const counters = new Map<string, Counter>();

const histograms = new Map<string, number[]>();

export function increment(name: string, delta = 1) {
  const current = counters.get(name) ?? { count: 0, lastReset: Date.now() };

  current.count += delta;
  counters.set(name, current);
}

export function recordDuration(name: string, durationMs: number) {
  const current = histograms.get(name) ?? [];

  current.push(durationMs);
  if (current.length > 500) {
    current.shift();
  }
  histograms.set(name, current);
}
