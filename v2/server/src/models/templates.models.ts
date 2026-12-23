import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceTemplate, parameter, templateParameter } from '@/db/schema';

const publicTemplateColumns = {
  id: deviceTemplate.id,
  organization_id: deviceTemplate.organizationId,
  name: deviceTemplate.name,
  description: deviceTemplate.description,
  run_metric_key: deviceTemplate.runMetricKey,
  run_rule: deviceTemplate.runRule,
  run_threshold: deviceTemplate.runThreshold,
  off_after_minutes: deviceTemplate.offAfterMinutes,
};

/** A counter is a reading to everyone outside the database; `is_counter` tells them apart. */
const kindColumn = sql<
  'reading' | 'context' | 'calculated'
>`case when ${parameter.kind} = 'counter' then 'reading' else ${parameter.kind} end`;

const parameterColumns = {
  id: templateParameter.id,
  parameter_id: templateParameter.parameterId,
  key: parameter.key,
  label: parameter.label,
  kind: kindColumn,
  data_type: parameter.dataType,
  unit: parameter.unit,
  symbol: parameter.symbol,
  formula: parameter.formula,
};

const liveTemplate = (id: string, organisationId: string) =>
  and(
    eq(deviceTemplate.id, id),
    eq(deviceTemplate.organizationId, organisationId),
    isNull(deviceTemplate.deletedAt),
  );

export function listTemplatesQuery(organisationId: string) {
  return db
    .select({
      ...publicTemplateColumns,
      parameter_count: sql<number>`(
        select count(*)::int from ${templateParameter} tp where tp.template_id = "device_templates"."id"
      )`,
      device_count: sql<number>`(
        select count(*)::int from ${device} d
        where d.template_id = "device_templates"."id" and d.deleted_at is null
      )`,
    })
    .from(deviceTemplate)
    .where(and(eq(deviceTemplate.organizationId, organisationId), isNull(deviceTemplate.deletedAt)))
    .orderBy(deviceTemplate.name);
}

export async function findTemplateQuery(id: string, organisationId: string) {
  const [row] = await db
    .select(publicTemplateColumns)
    .from(deviceTemplate)
    .where(liveTemplate(id, organisationId))
    .limit(1);

  return row;
}

export function listParametersQuery(templateId: string) {
  return db
    .select(parameterColumns)
    .from(templateParameter)
    .innerJoin(parameter, eq(templateParameter.parameterId, parameter.id))
    .where(eq(templateParameter.templateId, templateId))
    .orderBy(asc(parameter.label));
}

export async function countActiveDevicesQuery(templateId: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(device)
    .where(and(eq(device.templateId, templateId), isNull(device.deletedAt)));

  return row?.count ?? 0;
}

/** Creates a template with these parameters. */
export function createTemplateQuery(
  values: { organizationId: string; name: string; description: string | null },
  parameterIds: string[],
) {
  return db.transaction(async (tx) => {
    const id = crypto.randomUUID();

    const [created] = await tx
      .insert(deviceTemplate)
      .values({ id, ...values })
      .returning(publicTemplateColumns);

    if (parameterIds.length > 0) {
      await tx
        .insert(templateParameter)
        .values(
          parameterIds.map((parameterId) => ({ id: crypto.randomUUID(), templateId: id, parameterId })),
        );
    }
    if (!created) {
      throw new Error('The template could not be created');
    }

    return created;
  });
}

/** Replaces a template's parameters; applies to all its devices at once. */
export function replaceParametersQuery(templateId: string, parameterIds: string[]) {
  return db.transaction(async (tx) => {
    await tx.delete(templateParameter).where(eq(templateParameter.templateId, templateId));
    if (parameterIds.length > 0) {
      await tx
        .insert(templateParameter)
        .values(parameterIds.map((parameterId) => ({ id: crypto.randomUUID(), templateId, parameterId })));
    }
  });
}

export async function updateTemplateQuery(
  id: string,
  organisationId: string,
  values: Partial<
    Pick<
      typeof deviceTemplate.$inferInsert,
      'name' | 'description' | 'runMetricKey' | 'runRule' | 'runThreshold' | 'offAfterMinutes'
    >
  >,
) {
  const [row] = await db
    .update(deviceTemplate)
    .set(values)
    .where(liveTemplate(id, organisationId))
    .returning(publicTemplateColumns);

  return row;
}

/** Soft delete, so past dashboards and reports still name it. */
export async function removeTemplateQuery(id: string, organisationId: string) {
  const [row] = await db
    .update(deviceTemplate)
    .set({ deletedAt: new Date() })
    .where(liveTemplate(id, organisationId))
    .returning({ id: deviceTemplate.id });

  return row;
}

/** The parameters of a template of one kind, for telemetry and context ingestion. */
export function listTemplateParametersOfKindQuery(
  templateId: string,
  kind: 'reading' | 'context' | 'calculated',
) {
  return db
    .select({
      id: parameter.id,
      key: parameter.key,
      label: parameter.label,
      data_type: parameter.dataType,
      formula: parameter.formula,
    })
    .from(templateParameter)
    .innerJoin(parameter, eq(templateParameter.parameterId, parameter.id))
    .where(and(eq(templateParameter.templateId, templateId), eq(kindColumn, kind)))
    .orderBy(asc(parameter.label));
}

// Parameter catalogue

const catalogueColumns = {
  id: parameter.id,
  key: parameter.key,
  label: parameter.label,
  kind: kindColumn,
  unit: parameter.unit,
  symbol: parameter.symbol,
  data_type: parameter.dataType,
  is_counter: sql<boolean>`${parameter.kind} = 'counter'`,
  formula: parameter.formula,
  is_built_in: sql<boolean>`${parameter.organizationId} is null`,
};

const visibleTo = (organisationId: string) =>
  or(isNull(parameter.organizationId), eq(parameter.organizationId, organisationId));

/** Built-in parameters plus the organisation's own. */
export function listCatalogueQuery(organisationId: string) {
  return db
    .select(catalogueColumns)
    .from(parameter)
    .where(visibleTo(organisationId))
    .orderBy(asc(parameter.label));
}

export function findCatalogueEntriesQuery(ids: string[], organisationId: string) {
  if (ids.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select(catalogueColumns)
    .from(parameter)
    .where(and(inArray(parameter.id, ids), visibleTo(organisationId)));
}

export async function findCatalogueEntryByKeyQuery(key: string, organisationId: string) {
  const [row] = await db
    .select(catalogueColumns)
    .from(parameter)
    .where(and(eq(parameter.key, key), visibleTo(organisationId)))
    .limit(1);

  return row;
}

export async function insertCatalogueEntryQuery(
  values: Omit<typeof parameter.$inferInsert, 'id' | 'createdAt'>,
) {
  const [row] = await db
    .insert(parameter)
    .values({ ...values, id: crypto.randomUUID() })
    .returning(catalogueColumns);

  return row;
}

export function updateCatalogueEntryQuery(
  id: string,
  organisationId: string,
  values: Pick<typeof parameter.$inferInsert, 'label' | 'unit' | 'symbol' | 'formula'>,
) {
  return db
    .update(parameter)
    .set(values)
    .where(and(eq(parameter.id, id), eq(parameter.organizationId, organisationId)));
}
