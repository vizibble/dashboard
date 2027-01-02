import type { EntryValue } from '@vizibble/shared/context';
import { and, eq, inArray, sql } from 'drizzle-orm';

import { entryValue } from '@/db/schema';
import type { ContextChangeValues, Executor } from '@/models/context.models';

/** Stored values also carry the id of their key. */
export type StoredEntryValue = EntryValue & { id: string };

const owners = {
  stop: 'v.stop_id = "device_stops"."id"',
  reject: 'v.reject_id = "job_rejects"."id"',
  job: 'v.job_id = "jobs"."id"',
};

/** The values of each entry in a select, in the order its form asks them. */
export const entryValuesColumn = (entry: keyof typeof owners) => {
  const owner = sql.raw(owners[entry]);

  return sql<StoredEntryValue[]>`(
    select coalesce(json_agg(json_build_object('id', p.id, 'key', p.key, 'label', p.label,
      'value', coalesce(to_jsonb(v.value_text), to_jsonb(v.value_number))) order by p.position, p.label), '[]')
    from entry_values v join parameters p on p.id = v.parameter_id where ${owner})`;
};

/** The text an entry has for a key, like the reason that losses are added up by. */
export function textOf(values: EntryValue[], key: string) {
  const value = values.find((entry) => entry.key === key)?.value;

  return value === undefined ? null : String(value);
}

/** Sets the given keys on an entry; an empty value removes the key, and other keys stay. */
export async function setEntryValuesQuery(
  entry: { stopId: string } | { rejectId: string } | { jobId: string },
  changes: ContextChangeValues[],
  executor: Executor,
) {
  if (changes.length === 0) {
    return;
  }
  let owner;

  if ('stopId' in entry) {
    owner = eq(entryValue.stopId, entry.stopId);
  } else {
    owner = 'rejectId' in entry ? eq(entryValue.rejectId, entry.rejectId) : eq(entryValue.jobId, entry.jobId);
  }
  await executor.delete(entryValue).where(
    and(
      owner,
      inArray(
        entryValue.parameterId,
        changes.map((change) => change.definitionId),
      ),
    ),
  );
  const filled = changes.filter((change) => change.valueText !== null || change.valueNumber !== null);

  if (filled.length > 0) {
    await executor.insert(entryValue).values(
      filled.map(({ definitionId, valueText, valueNumber }) => ({
        ...entry,
        id: crypto.randomUUID(),
        parameterId: definitionId,
        valueText,
        valueNumber,
      })),
    );
  }
}
