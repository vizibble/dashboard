import type { telemetry } from '@/db/schema';
import { contextValueSchema } from '@vizibble/shared/context';
import { evaluateFormula } from '@vizibble/shared/formula';
import type { IngestTelemetryInput } from '@vizibble/shared/telemetry';

type Reading = { key: string; at: Date; value: IngestTelemetryInput[number]['values'][string] };
export type DataType = 'number' | 'integer' | 'string' | 'boolean';
type Row = Omit<typeof telemetry.$inferInsert, 'deviceId'>;

/**
 * Splits what a device sent into readings and context, by the template's context keys. Keys the template
 * doesn't have count as readings, so they show up as ignored inputs on the device.
 */
export function splitEntries(entries: IngestTelemetryInput, contextKeys: Set<string>) {
  const readings: Reading[] = [];

  const context: { key: string; at: Date; value: string | number | null }[] = [];

  const skippedContext: string[] = [];

  for (const entry of entries) {
    const at = new Date(entry.at);

    for (const [key, value] of Object.entries(entry.values)) {
      if (!contextKeys.has(key)) {
        readings.push({ key, at, value });
        continue;
      }
      const parsed = contextValueSchema.safeParse(value);

      if (parsed.success) {
        context.push({ key, at, value: parsed.data });
      } else {
        skippedContext.push(key);
      }
    }
  }

  return { readings, context, skippedContext };
}

/** Where a device's readings go: the device itself, under the metric name the hardware sends. */
export type DeviceRouting = {
  deviceId: string;
  /** deviceId → metric key → data type, from each device's template. */
  metricTypes: Map<string, Map<string, DataType>>;
};

/** Why a reading can't be stored, or null when it can. */
function problem({ key, value }: Reading, dataType: DataType | undefined) {
  if (!dataType) {
    return `The machine has no "${key}" reading in its template`;
  }
  if (value === null) {
    return `"${key}" has no value`;
  }
  const expected = dataType === 'integer' ? 'number' : dataType;

  if (typeof value !== expected) {
    return `"${key}" needs a ${expected} value`;
  }
  if (dataType === 'integer' && !Number.isInteger(value)) {
    return `"${key}" needs a whole number`;
  }

  return null;
}

/**
 * Groups a device's readings by device. Unusable readings are skipped, not rejected, so one
 * bad input can't block a device's offline backlog; `problems` says why, per input.
 */
export function routeReadings(readings: Reading[], routing: DeviceRouting) {
  const byDevice = new Map<string, Row[]>();

  let skipped = 0;

  const problems = new Map<string, string>();

  for (const reading of readings) {
    const deviceId = routing.deviceId;

    const { key, at, value } = reading;

    const why = problem(reading, routing.metricTypes.get(deviceId)?.get(key));

    if (why) {
      skipped += 1;
      problems.set(key, why);
      continue;
    }
    problems.delete(key);
    const rows = byDevice.get(deviceId) ?? [];

    rows.push({
      metricKey: key,
      timestamp: at,
      valueNumeric: typeof value === 'number' ? value : null,
      valueText: typeof value === 'string' ? value : null,
      valueBoolean: typeof value === 'boolean' ? value : null,
    });
    byDevice.set(deviceId, rows);
  }

  return { byDevice, skipped, problems };
}

/**
 * Adds a row for each calculated parameter at every timestamp where all its inputs were sent.
 * Stored like readings, so dashboards, alerts and reports treat them the same way.
 */
export function withCalculated(rows: Row[], calculated: { key: string; formula: string | null }[]): Row[] {
  if (calculated.length === 0) {
    return rows;
  }
  const byTime = new Map<number, Record<string, number | null>>();

  for (const row of rows) {
    const time = row.timestamp instanceof Date ? row.timestamp.getTime() : 0;

    const values = byTime.get(time) ?? {};

    values[row.metricKey] = row.valueNumeric ?? null;
    byTime.set(time, values);
  }
  const added: Row[] = [];

  for (const [time, values] of byTime) {
    for (const { key, formula } of calculated) {
      const value = formula ? evaluateFormula(formula, values) : null;

      if (value !== null && Number.isFinite(value)) {
        added.push({
          metricKey: key,
          timestamp: new Date(time),
          valueNumeric: value,
          valueText: null,
          valueBoolean: null,
        });
      }
    }
  }

  return [...rows, ...added];
}

// shortcut: a device can register at most 64 input names, so a broken one can't grow forever; raise if real hardware needs more.
const MAX_INPUTS = 64;

export type LatestInput = {
  name: string;
  valueNumeric: number | null;
  valueText: string | null;
  valueBoolean: boolean | null;
  at: Date;
  problem: string | null;
};

/** The newest value of each input in a batch, with why it was skipped, to store on the device. */
export function latestInputs(readings: Reading[], problems: Map<string, string>, knownInputs: string[]) {
  const latest = new Map<string, LatestInput>();

  const names = new Set(knownInputs);

  for (const { key: name, at, value } of readings) {
    // An empty value has nothing to show.
    if (value === null) {
      continue;
    }
    const seen = latest.get(name);

    if ((seen && seen.at >= at) || (!names.has(name) && names.size >= MAX_INPUTS)) {
      continue;
    }
    names.add(name);
    latest.set(name, {
      name,
      valueNumeric: typeof value === 'number' ? value : null,
      valueText: typeof value === 'string' ? value.slice(0, 100) : null,
      valueBoolean: typeof value === 'boolean' ? value : null,
      at,
      problem: problems.get(name) ?? null,
    });
  }

  return [...latest.values()];
}
