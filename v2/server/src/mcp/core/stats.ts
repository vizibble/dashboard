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

export function statsSnapshot() {
  return {
    counters: Object.fromEntries([...counters.entries()].map(([name, value]) => [name, value.count])),
    histograms: Object.fromEntries(
      [...histograms.entries()].map(([name, values]) => [
        name,
        {
          count: values.length,
          max: values.length ? Math.max(...values) : 0,
          average: values.length
            ? Math.round(values.reduce((total, value) => total + value, 0) / values.length)
            : 0,
        },
      ]),
    ),
  };
}

export function resetStats() {
  counters.clear();
  histograms.clear();
}
