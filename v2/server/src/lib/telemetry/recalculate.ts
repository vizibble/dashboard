import { logger } from '@/lib/core/logger';
import { calculate, dependingOn, inputsOf, type CalculatedField } from '@/lib/telemetry/calculate';
import { listDeviceContextKeysQuery } from '@/models/context.models';
import { nextReadingQuery, replaceCalculatedQuery } from '@/models/telemetry.models';
import { listTemplateParametersOfKindQuery } from '@/models/templates.models';

const DAY = 86_400_000;

type Device = { id: string; templateId: string };

/**
 * Works out a device's calculated fields again over [from, to] from its stored readings and job values.
 * New readings and corrected jobs both go through here, so they can't disagree. A day at a time, so a
 * long correction stays small in memory.
 */
async function recalculate(device: Device, fields: CalculatedField[], from: Date, to: Date) {
  const { keys, rises } = inputsOf(fields);

  if (keys.length === 0 || from > to) {
    return;
  }
  // A late reading also changes how much the one after it rose by.
  const after = rises.length > 0 ? await nextReadingQuery(device.id, rises, to) : undefined;

  const end = after ?? to;

  for (let start = from.getTime(); start <= end.getTime(); start += DAY) {
    await replaceCalculatedQuery(
      {
        deviceId: device.id,
        keys,
        rises,
        fields: fields.map((field) => field.key),
        from: new Date(start),
        to: new Date(Math.min(start + DAY - 1, end.getTime())),
      },
      ({ readings, context, previous }) => calculate(fields, readings, context, previous),
    );
  }
}

/** After readings arrive: everything calculated from them. */
export async function calculateNewReadings(device: Device, times: number[]) {
  const fields = await listTemplateParametersOfKindQuery(device.templateId, 'calculated');

  if (fields.length === 0 || times.length === 0) {
    return;
  }
  const from = times.reduce((a, b) => Math.min(a, b));

  const to = times.reduce((a, b) => Math.max(a, b));

  await recalculate(device, fields, new Date(from), new Date(to));
}

/**
 * After a device's job values changed from `from` on: what is calculated with them, up to now. The change
 * itself is already saved, so a failure here is logged instead of telling the person it wasn't.
 */
export async function recalculateFromJob(device: Device, changedAt: (Date | null | undefined | false)[]) {
  const times = changedAt.flatMap((at) => (at ? [at.getTime()] : []));

  if (times.length === 0) {
    return;
  }
  try {
    const [calculated, context] = await Promise.all([
      listTemplateParametersOfKindQuery(device.templateId, 'calculated'),
      listDeviceContextKeysQuery(device.templateId),
    ]);

    const fields = dependingOn(calculated, new Set(context.map((key) => key.key)));

    // What they are worked out from is needed too, so fields between them stay in.
    if (fields.length > 0) {
      await recalculate(device, withSources(fields, calculated), new Date(Math.min(...times)), new Date());
    }
  } catch (error) {
    logger.error('Could not work out calculated fields again', { deviceId: device.id, error });
  }
}

/** Adds the calculated fields that `fields` are worked out from. */
function withSources(fields: CalculatedField[], all: CalculatedField[]) {
  const wanted = new Set(fields.map((field) => field.key));

  for (const key of wanted) {
    const field = all.find((item) => item.key === key);

    for (const source of field ? inputsOf([field]).keys : []) {
      if (all.some((item) => item.key === source)) {
        // Growing a set while it is read visits what was added.
        wanted.add(source);
      }
    }
  }

  return all.filter((field) => wanted.has(field.key));
}
