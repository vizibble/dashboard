import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  alertRule,
  alertState,
  deviceContext,
  deviceTemplate,
  entryValue,
  jobReject,
  jobRun,
  parameter,
  parameterOption,
  parameterOptionValue,
  templateParameter,
} from '@/db/schema';
import { defaultOptions } from '@/lib/context/default-options';
import type { Executor } from '@/models/context.models';

const optionColumns = {
  id: parameterOption.id,
  parameter_id: parameterOption.parameterId,
  name: parameterOption.name,
};

const owned = (id: string, organisationId: string) =>
  and(eq(parameterOption.id, id), eq(parameterOption.organizationId, organisationId));

/** Ids of the list parameters the organisation's templates use. */
export async function listUsedListIdsQuery(organisationId: string) {
  const rows = await db
    .selectDistinct({ id: parameter.id })
    .from(templateParameter)
    .innerJoin(deviceTemplate, eq(templateParameter.templateId, deviceTemplate.id))
    .innerJoin(parameter, eq(templateParameter.parameterId, parameter.id))
    .where(
      and(
        eq(deviceTemplate.organizationId, organisationId),
        isNull(deviceTemplate.deletedAt),
        eq(parameter.usesList, true),
      ),
    );

  return new Set(rows.map((row) => row.id));
}

/** Every list entry with what choosing it sets. */
export async function listOptionsQuery(organisationId: string) {
  const [options, values] = await Promise.all([
    db
      .select(optionColumns)
      .from(parameterOption)
      .where(eq(parameterOption.organizationId, organisationId))
      .orderBy(asc(parameterOption.name)),
    db
      .select({
        option_id: parameterOptionValue.optionId,
        key: parameter.key,
        value: sql<
          string | number
        >`coalesce(to_jsonb(${parameterOptionValue.valueText}), to_jsonb(${parameterOptionValue.valueNumber}))`,
      })
      .from(parameterOptionValue)
      .innerJoin(parameterOption, eq(parameterOptionValue.optionId, parameterOption.id))
      .innerJoin(parameter, eq(parameterOptionValue.parameterId, parameter.id))
      .where(eq(parameterOption.organizationId, organisationId)),
  ]);

  const valuesOf = Map.groupBy(values, (row) => row.option_id);

  return options.map((option) => ({
    ...option,
    values: (valuesOf.get(option.id) ?? []).map(({ key, value }) => ({ key, value })),
  }));
}

/** Fills a new organisation's built-in lists with their usual entries. */
export async function insertDefaultOptionsQuery(organisationId: string) {
  const lists = await db
    .select({ id: parameter.id, key: parameter.key })
    .from(parameter)
    .where(and(isNull(parameter.organizationId), inArray(parameter.key, Object.keys(defaultOptions))));

  const options = lists.flatMap(({ id, key }) =>
    (defaultOptions[key] ?? []).map((name) => ({
      id: crypto.randomUUID(),
      organizationId: organisationId,
      parameterId: id,
      name,
    })),
  );

  if (options.length > 0) {
    await db.insert(parameterOption).values(options).onConflictDoNothing();
  }
}

export type OptionValues = Omit<typeof parameterOptionValue.$inferInsert, 'optionId'>[];

async function replaceValuesQuery(optionId: string, values: OptionValues, executor: Executor) {
  await executor.delete(parameterOptionValue).where(eq(parameterOptionValue.optionId, optionId));
  if (values.length > 0) {
    await executor.insert(parameterOptionValue).values(values.map((value) => ({ ...value, optionId })));
  }
}

/** Adds an entry; undefined when the list already has that name. */
export function insertOptionQuery(option: typeof parameterOption.$inferInsert, values: OptionValues) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(parameterOption)
      .values(option)
      .onConflictDoNothing()
      .returning(optionColumns);

    if (row) {
      await replaceValuesQuery(row.id, values, tx);
    }

    return row;
  });
}

export async function findOptionQuery(id: string, organisationId: string) {
  const [row] = await db.select(optionColumns).from(parameterOption).where(owned(id, organisationId));

  return row;
}

/** Saves an entry. A rename also renames it wherever it was recorded, so reports stay together. */
export function updateOptionQuery(id: string, organisationId: string, name: string, values: OptionValues) {
  return db.transaction(async (tx) => {
    const [before] = await tx
      .select(optionColumns)
      .from(parameterOption)
      .where(owned(id, organisationId))
      .for('update');

    if (!before) {
      return undefined;
    }
    const [after] = await tx
      .update(parameterOption)
      .set({ name })
      .where(owned(id, organisationId))
      .returning(optionColumns);

    await replaceValuesQuery(id, values, tx);

    if (after && after.name !== before.name) {
      await tx
        .update(deviceContext)
        .set({ valueText: after.name })
        .where(
          and(
            eq(deviceContext.organizationId, organisationId),
            eq(deviceContext.parameterId, before.parameter_id),
            eq(deviceContext.valueText, before.name),
          ),
        );
      // Entries of other lists that fill this key.
      await tx
        .update(parameterOptionValue)
        .set({ valueText: after.name })
        .where(
          and(
            eq(parameterOptionValue.parameterId, before.parameter_id),
            eq(parameterOptionValue.valueText, before.name),
            inArray(
              parameterOptionValue.optionId,
              tx
                .select({ id: parameterOption.id })
                .from(parameterOption)
                .where(eq(parameterOption.organizationId, organisationId)),
            ),
          ),
        );
      // Stop, reject and planned job entries. A built-in list is shared, so only this organisation's entries.
      await tx.execute(sql`
        update ${entryValue} v set value_text = ${after.name}
        where v.parameter_id = ${before.parameter_id} and v.value_text = ${before.name}
          and (exists (select 1 from device_stops s where s.id = v.stop_id and s.organization_id = ${organisationId})
            or exists (select 1 from job_rejects r join job_runs j on j.id = r.job_run_id
              where r.id = v.reject_id and j.organization_id = ${organisationId})
            or exists (select 1 from jobs b where b.id = v.job_id and b.organization_id = ${organisationId}))`);
      // A new name for the same entry is not a change to alert on.
      await tx.execute(sql`
        update ${alertState} s set value_text = ${after.name}
        from ${alertRule} r, ${parameter} p
        where r.id = s.rule_id and r.organization_id = ${organisationId} and r.operator = 'changed'
          and p.id = ${before.parameter_id} and p.key = r.metric_key and s.value_text = ${before.name}`);
      // Reject entries also keep who made them by name.
      const [operator] = await tx
        .select({ id: parameter.id })
        .from(parameter)
        .where(
          and(
            eq(parameter.id, before.parameter_id),
            isNull(parameter.organizationId),
            eq(parameter.key, 'operator'),
          ),
        );

      if (operator) {
        await tx
          .update(jobReject)
          .set({ operator: after.name })
          .where(
            and(
              eq(jobReject.operator, before.name),
              inArray(
                jobReject.jobRunId,
                tx.select({ id: jobRun.id }).from(jobRun).where(eq(jobRun.organizationId, organisationId)),
              ),
            ),
          );
      }
    }

    return after;
  });
}

export async function deleteOptionQuery(id: string, organisationId: string) {
  const [row] = await db
    .delete(parameterOption)
    .where(owned(id, organisationId))
    .returning({ id: parameterOption.id });

  return row;
}
