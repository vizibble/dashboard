import type { telemetry } from '@/db/schema';
import { evaluateFormula } from '@vizibble/shared/formula';
import type { IngestTelemetryInput } from '@vizibble/shared/telemetry';

type Reading = IngestTelemetryInput['readings'][number];
export type DataType = 'number' | 'integer' | 'string' | 'boolean';
type Row = Omit<typeof telemetry.$inferInsert, 'deviceId'>;

/** Where a device's readings go: the device itself, under the metric name the hardware sends. */
export type DeviceRouting = {
  deviceId: string;
  /** deviceId → metric key → data type, from each device's template. */
  metricTypes: Map<string, Map<string, DataType>>;
};

/** Why a reading can't be stored, or null when it can. */
function problem(reading: Reading, metricKey: string, dataType: DataType | undefined) {
  if (!dataType) {
    return `The machine has no "${metricKey}" reading in its template`;
  }
  const sent = 'value_type' in reading ? reading.value_type : 'number';

  const expected = dataType === 'integer' ? 'number' : dataType;

  if (sent !== expected) {
    return `"${metricKey}" needs a ${expected} value`;
  }
  if (dataType === 'integer' && 'value_numeric' in reading && !Number.isInteger(reading.value_numeric)) {
    return `"${metricKey}" needs a whole number`;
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

    const why = problem(
      reading,
      reading.metric_key,
      routing.metricTypes.get(deviceId)?.get(reading.metric_key),
    );

    if (why) {
      skipped += 1;
      problems.set(reading.metric_key, why);
      continue;
    }
    problems.delete(reading.metric_key);
    const rows = byDevice.get(deviceId) ?? [];

    rows.push({
      metricKey: reading.metric_key,
      timestamp: new Date(reading.timestamp),
      valueNumeric: 'value_numeric' in reading ? String(reading.value_numeric) : null,
      valueText: 'value_text' in reading ? reading.value_text : null,
      valueBoolean: 'value_boolean' in reading ? reading.value_boolean : null,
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

    values[row.metricKey] = row.valueNumeric == null ? null : Number(row.valueNumeric);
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
          valueNumeric: String(value),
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

  for (const reading of readings) {
    const name = reading.metric_key;

    const at = new Date(reading.timestamp);

    const seen = latest.get(name);

    if ((seen && seen.at >= at) || (!names.has(name) && names.size >= MAX_INPUTS)) {
      continue;
    }
    names.add(name);
    latest.set(name, {
      name,
      valueNumeric: 'value_numeric' in reading ? reading.value_numeric : null,
      valueText: 'value_text' in reading ? reading.value_text.slice(0, 100) : null,
      valueBoolean: 'value_boolean' in reading ? reading.value_boolean : null,
      at,
      problem: problems.get(name) ?? null,
    });
  }

  return [...latest.values()];
}
