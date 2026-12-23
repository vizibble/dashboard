import { and, asc, eq, isNull, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { deviceContext, parameter, parameterOption } from '@/db/schema';

const optionColumns = {
  id: parameterOption.id,
  parameter_id: parameterOption.parameterId,
  name: parameterOption.name,
  ideal_rate: parameterOption.idealRate,
  counts_per_unit: parameterOption.countsPerUnit,
};

const owned = (id: string, organisationId: string) =>
  and(eq(parameterOption.id, id), eq(parameterOption.organizationId, organisationId));

export function listOptionsQuery(organisationId: string) {
  return db
    .select(optionColumns)
    .from(parameterOption)
    .where(eq(parameterOption.organizationId, organisationId))
    .orderBy(asc(parameterOption.name));
}

/** Adds an entry; undefined when the list already has that name. */
export async function insertOptionQuery(values: typeof parameterOption.$inferInsert) {
  const [row] = await db
    .insert(parameterOption)
    .values(values)
    .onConflictDoNothing()
    .returning(optionColumns);

  return row;
}

/** Saves an entry. A rename also renames it in past job details, so reports stay together. */
export function updateOptionQuery(
  id: string,
  organisationId: string,
  values: Pick<typeof parameterOption.$inferInsert, 'name' | 'idealRate' | 'countsPerUnit'>,
) {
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
      .set(values)
      .where(owned(id, organisationId))
      .returning(optionColumns);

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

/** The rates saved on the built-in Item list entry with this name. */
export async function findItemDefaultsQuery(organisationId: string, name: string) {
  const [row] = await db
    .select(optionColumns)
    .from(parameterOption)
    .innerJoin(parameter, eq(parameterOption.parameterId, parameter.id))
    .where(
      and(
        eq(parameterOption.organizationId, organisationId),
        isNull(parameter.organizationId),
        eq(parameter.key, 'item'),
        sql`lower(${parameterOption.name}) = lower(${name})`,
      ),
    );

  return row;
}
