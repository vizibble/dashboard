import type { RecordedOn } from '@vizibble/shared/context';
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
  idle_after_minutes: deviceTemplate.idleAfterMinutes,
  output_metric_key: deviceTemplate.outputMetricKey,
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
  adds_up: parameter.addsUp,
  recorded_on: parameter.recordedOn,
  required: templateParameter.required,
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

export type TemplateParameterValues = { parameterId: string; required: boolean };

/** Creates a template with these parameters. */
export function createTemplateQuery(
  values: { organizationId: string; name: string; description: string | null },
  parameters: TemplateParameterValues[],
) {
  return db.transaction(async (tx) => {
    const id = crypto.randomUUID();

    const [created] = await tx
      .insert(deviceTemplate)
      .values({ id, ...values })
      .returning(publicTemplateColumns);

    if (parameters.length > 0) {
      await tx
        .insert(templateParameter)
        .values(parameters.map((values) => ({ ...values, id: crypto.randomUUID(), templateId: id })));
    }
    if (!created) {
      throw new Error('The template could not be created');
    }

    return created;
  });
}

/** Replaces a template's parameters; applies to all its devices at once. */
export function replaceParametersQuery(templateId: string, parameters: TemplateParameterValues[]) {
  return db.transaction(async (tx) => {
    await tx.delete(templateParameter).where(eq(templateParameter.templateId, templateId));
    if (parameters.length > 0) {
      await tx
        .insert(templateParameter)
        .values(parameters.map((values) => ({ ...values, id: crypto.randomUUID(), templateId })));
    }
  });
}

export async function updateTemplateQuery(
  id: string,
  organisationId: string,
  values: Partial<
    Pick<
      typeof deviceTemplate.$inferInsert,
      | 'name'
      | 'description'
      | 'runMetricKey'
      | 'runRule'
      | 'runThreshold'
      | 'offAfterMinutes'
      | 'idleAfterMinutes'
      | 'outputMetricKey'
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

/** A parameter with its rules for jobs and lists. */
export const contextKeyColumns = {
  id: parameter.id,
  key: parameter.key,
  label: parameter.label,
  data_type: parameter.dataType,
  recorded_on: parameter.recordedOn,
  uses_list: parameter.usesList,
  starts_job: parameter.startsJob,
  filled_by: parameter.filledById,
  outlasts_job: parameter.outlastsJob,
};

/** The parameters of a template of one kind; context can be narrowed to where it is recorded. */
export function listTemplateParametersOfKindQuery(
  templateId: string,
  kind: 'reading' | 'context' | 'calculated',
  recordedOn?: RecordedOn,
) {
  return db
    .select({ ...contextKeyColumns, formula: parameter.formula, required: templateParameter.required })
    .from(templateParameter)
    .innerJoin(parameter, eq(templateParameter.parameterId, parameter.id))
    .where(
      and(
        eq(templateParameter.templateId, templateId),
        eq(kindColumn, kind),
        recordedOn ? eq(parameter.recordedOn, recordedOn) : undefined,
      ),
    )
    .orderBy(asc(parameter.position), asc(parameter.label));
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
  adds_up: parameter.addsUp,
  formula: parameter.formula,
  recorded_on: parameter.recordedOn,
  uses_list: parameter.usesList,
  starts_job: parameter.startsJob,
  filled_by: parameter.filledById,
  is_built_in: sql<boolean>`${parameter.organizationId} is null`,
};

const visibleTo = (organisationId: string) =>
  or(isNull(parameter.organizationId), eq(parameter.organizationId, organisationId));

/** What a template can use: built-in parameters plus the organisation's own. */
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
  values: Pick<
    typeof parameter.$inferInsert,
    'label' | 'unit' | 'symbol' | 'formula' | 'addsUp' | 'usesList' | 'startsJob' | 'filledById'
  >,
) {
  return db
    .update(parameter)
    .set(values)
    .where(and(eq(parameter.id, id), eq(parameter.organizationId, organisationId)));
}

/** Saves a unit's two fields together: how many go into one, and the amount. */
export function saveUnitQuery(
  organisationId: string,
  size: { key: string; label: string; filledById: string; reuse: boolean },
  unit: { id: string | null; key: string; label: string; formula: string },
) {
  return db.transaction(async (tx) => {
    if (size.reuse) {
      await tx
        .update(parameter)
        .set({ label: size.label, filledById: size.filledById })
        .where(and(eq(parameter.key, size.key), eq(parameter.organizationId, organisationId)));
    } else {
      await tx.insert(parameter).values({
        id: crypto.randomUUID(),
        organizationId: organisationId,
        key: size.key,
        label: size.label,
        kind: 'context',
        dataType: 'number',
        filledById: size.filledById,
      });
    }
    const { id, key, label, formula } = unit;

    const saved = { label, formula, addsUp: true };

    const [row] = id
      ? await tx
          .update(parameter)
          .set(saved)
          .where(and(eq(parameter.id, id), eq(parameter.organizationId, organisationId)))
          .returning(catalogueColumns)
      : await tx
          .insert(parameter)
          .values({
            ...saved,
            id: crypto.randomUUID(),
            organizationId: organisationId,
            key,
            kind: 'calculated',
            dataType: 'number',
          })
          .returning(catalogueColumns);

    return row;
  });
}
