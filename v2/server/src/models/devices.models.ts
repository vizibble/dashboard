import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceInput, deviceTemplate, jobCard } from '@/db/schema';

/** What the API exposes: the template a device instantiates, never the internal version. */
const publicDeviceColumns = {
  id: device.id,
  name: device.name,
  location_id: device.locationId,
  template_id: deviceTemplate.id,
  template_name: deviceTemplate.name,
  last_seen_at: device.lastSeenAt,
};

function selectDevices() {
  return db
    .select(publicDeviceColumns)
    .from(device)
    .innerJoin(deviceTemplate, eq(device.templateId, deviceTemplate.id));
}

export function listDevicesQuery(
  organisationId: string,
  filters: { locationId?: string; templateId?: string } = {},
) {
  return selectDevices()
    .where(
      and(
        eq(device.organizationId, organisationId),
        isNull(device.deletedAt),
        filters.locationId ? eq(device.locationId, filters.locationId) : undefined,
        filters.templateId ? eq(deviceTemplate.id, filters.templateId) : undefined,
      ),
    )
    .orderBy(device.name);
}

export async function findDeviceQuery(id: string, organisationId: string) {
  const [row] = await selectDevices()
    .where(and(eq(device.id, id), eq(device.organizationId, organisationId), isNull(device.deletedAt)))
    .limit(1);

  return row;
}

/** The stored row of an active device, internal columns included. */
export async function findDeviceRowQuery(id: string, organisationId: string) {
  const [row] = await db
    .select()
    .from(device)
    .where(and(eq(device.id, id), eq(device.organizationId, organisationId), isNull(device.deletedAt)))
    .limit(1);

  return row;
}

export async function insertDeviceQuery(values: typeof device.$inferInsert) {
  const [row] = await db.insert(device).values(values).returning({ id: device.id });

  return row;
}

export async function updateDeviceQuery(
  id: string,
  organisationId: string,
  values: Partial<Pick<typeof device.$inferInsert, 'name' | 'locationId' | 'templateId' | 'deviceKey'>>,
) {
  const [row] = await db
    .update(device)
    .set(values)
    .where(and(eq(device.id, id), eq(device.organizationId, organisationId), isNull(device.deletedAt)))
    .returning({ id: device.id });

  return row;
}

/** The active device a key belongs to; the key is stored as a hash. */
export async function findDeviceByKeyHashQuery(keyHash: string) {
  const [row] = await db
    .select()
    .from(device)
    .where(and(eq(device.deviceKey, keyHash), isNull(device.deletedAt)));

  return row;
}

/** The last value of each input a device sent, by name. */
export function listDeviceInputsQuery(deviceId: string) {
  return db
    .select({
      name: deviceInput.name,
      value_numeric: deviceInput.valueNumeric,
      value_text: deviceInput.valueText,
      value_boolean: deviceInput.valueBoolean,
      at: deviceInput.at,
      problem: deviceInput.problem,
    })
    .from(deviceInput)
    .where(eq(deviceInput.deviceId, deviceId))
    .orderBy(asc(deviceInput.name));
}

/** Upserts the latest value of each input; an older value never overwrites a newer one. */
export async function touchDeviceInputsQuery(rows: (typeof deviceInput.$inferInsert)[]) {
  if (!rows.length) {
    return;
  }

  await db
    .insert(deviceInput)
    .values(rows)
    .onConflictDoUpdate({
      target: [deviceInput.deviceId, deviceInput.name],
      set: {
        valueNumeric: sql`excluded.value_numeric`,
        valueText: sql`excluded.value_text`,
        valueBoolean: sql`excluded.value_boolean`,
        at: sql`excluded.at`,
        problem: sql`excluded.problem`,
      },
      setWhere: sql`excluded.at >= ${deviceInput.at}`,
    });
}

/** Soft delete: readings stay. The key stops working because deleted devices are never matched. */
export function removeDeviceQuery(id: string, organisationId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(device)
      .set({ deletedAt: new Date(), locationId: null })
      .where(and(eq(device.id, id), eq(device.organizationId, organisationId), isNull(device.deletedAt)))
      .returning({ id: device.id });

    // A job left running on a deleted machine could never be ended.
    if (row) {
      await tx
        .update(jobCard)
        .set({ endedAt: sql`greatest(now(), ${jobCard.startedAt} + interval '1 second')` })
        .where(and(eq(jobCard.deviceId, id), isNull(jobCard.endedAt)));
    }

    return row;
  });
}
