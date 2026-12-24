import type { RecordedOn } from '@vizibble/shared/context';
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceContext, parameter, templateParameter, user } from '@/db/schema';
import { contextKeyColumns, listTemplateParametersOfKindQuery } from '@/models/templates.models';

/** What a template asks its devices for: on the device itself, or on each stop or reject entry. */
export function listDeviceContextKeysQuery(templateId: string, recordedOn: RecordedOn = 'device') {
  return listTemplateParametersOfKindQuery(templateId, 'context', recordedOn);
}

/** Every context key, built-in or the organisation's own. */
export function listContextKeysQuery(organisationId: string) {
  return db
    .select(contextKeyColumns)
    .from(parameter)
    .where(
      and(
        eq(parameter.kind, 'context'),
        or(isNull(parameter.organizationId), eq(parameter.organizationId, organisationId)),
      ),
    )
    .orderBy(asc(parameter.position), asc(parameter.label));
}

// Changes

export type ContextChangeValues = {
  deviceId: string;
  definitionId: string;
  at: Date;
  valueText: string | null;
  valueNumber: number | null;
};

export type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Stores changes in one transaction. A change at the same moment as an existing one replaces it;
 * a change to the value the key already had is skipped, unless `keepSame` (a job card keeps all
 * its values at its start). Returns how many were stored.
 */
export function setContextQuery(
  target: { organisationId: string; source: 'device' | 'user'; setBy: string | null; keepSame?: boolean },
  changes: ContextChangeValues[],
  executor: Executor = db,
) {
  return executor.transaction(async (tx) => {
    let stored = 0;

    for (const change of changes) {
      const result = await tx.execute(sql`
        insert into ${deviceContext}
          (id, organization_id, device_id, parameter_id, at, value_text, value_number, source, set_by)
        select ${crypto.randomUUID()}, ${target.organisationId}, ${change.deviceId}, ${change.definitionId},
          ${change.at.toISOString()}::timestamptz, ${change.valueText}, ${change.valueNumber}::float8,
          ${target.source}, ${target.setBy}
        where ${target.keepSame ?? false} or not exists (
          select 1 from (
            select value_text, value_number from ${deviceContext}
            where device_id = ${change.deviceId} and parameter_id = ${change.definitionId}
              and at < ${change.at.toISOString()}::timestamptz
            order by at desc limit 1
          ) previous
          where previous.value_text is not distinct from ${change.valueText}
            and previous.value_number is not distinct from ${change.valueNumber}::float8
        )
        on conflict (device_id, parameter_id, at) do update
          set value_text = excluded.value_text, value_number = excluded.value_number,
            source = excluded.source, set_by = excluded.set_by`);

      stored += result.count;
    }

    return stored;
  });
}

const changeColumns = {
  id: deviceContext.id,
  definition_id: deviceContext.parameterId,
  key: parameter.key,
  label: parameter.label,
  position: parameter.position,
  at: deviceContext.at,
  value_text: deviceContext.valueText,
  value_number: deviceContext.valueNumber,
  source: deviceContext.source,
  set_by: user.name,
};

/** Changes on a device in [from, to), newest first. */
export function listContextChangesQuery(deviceId: string, from: Date, to: Date) {
  return db
    .select(changeColumns)
    .from(deviceContext)
    .innerJoin(parameter, eq(deviceContext.parameterId, parameter.id))
    .leftJoin(user, eq(deviceContext.setBy, user.id))
    .where(and(eq(deviceContext.deviceId, deviceId), gte(deviceContext.at, from), lt(deviceContext.at, to)))
    .orderBy(desc(deviceContext.at));
}

/** The value one key has now on each of these devices whose template asks for it. */
export function listContextNowQuery(deviceIds: string[], key: string) {
  if (deviceIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select({
      deviceId: device.id,
      deviceName: device.name,
      text: sql<string | null>`(select coalesce(c.value_text, c.value_number::text) from device_context c
        where c.device_id = ${device.id} and c.parameter_id = ${parameter.id} and c.at <= now()
        order by c.at desc limit 1)`,
    })
    .from(device)
    .innerJoin(templateParameter, eq(templateParameter.templateId, device.templateId))
    .innerJoin(parameter, eq(templateParameter.parameterId, parameter.id))
    .where(and(inArray(device.id, deviceIds), eq(parameter.kind, 'context'), eq(parameter.key, key)))
    .orderBy(asc(device.name));
}

/** The last change of each key before `at`: the context in force at that moment. */
export function listContextAtQuery(deviceId: string, at: Date) {
  return db
    .selectDistinctOn([deviceContext.parameterId], changeColumns)
    .from(deviceContext)
    .innerJoin(parameter, eq(deviceContext.parameterId, parameter.id))
    .leftJoin(user, eq(deviceContext.setBy, user.id))
    .where(and(eq(deviceContext.deviceId, deviceId), lt(deviceContext.at, at)))
    .orderBy(deviceContext.parameterId, desc(deviceContext.at));
}
