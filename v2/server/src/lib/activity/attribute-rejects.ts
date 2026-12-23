import { rejectedCount } from '@vizibble/shared/job-cards';

/** One job's details and rejects, as recorded. */
export type JobRejects = {
  /** Part of the job inside the range, 0 to 1. */
  share: number;
  /** Text details set during the job. */
  context: { key: string; value: string }[];
  /** Latest total the machine sent during the job. */
  machineTotal: number | null;
  entries: { quantity: number; reason: string | null; operator: string | null }[];
};

export const SHARED_JOB = 'Shared job';

/**
 * Who and what the rejects belong to. A detail with one value during the job takes them all; with
 * several nobody can tell, unless the entry names its operator.
 */
export function attributeRejects(jobs: JobRejects[], keys: string[]) {
  const byReason = new Map<string, number>();

  const byValue = new Map<string, Map<string, number>>(keys.map((key) => [key, new Map()]));

  let total: number | null = null;

  for (const job of jobs) {
    const values = new Map(
      keys.map((key) => [
        key,
        [...new Set(job.context.flatMap((row) => (row.key === key ? [row.value] : [])))],
      ]),
    );

    let entries = job.entries;

    // Pieces the machine counted that nobody has explained yet.
    if (job.machineTotal !== null) {
      const explained = entries.reduce((sum, entry) => sum + entry.quantity, 0);

      const rest = rejectedCount(job.machineTotal, entries) - explained;

      if (rest > 0 || entries.length === 0) {
        entries = [...entries, { quantity: rest, reason: null, operator: null }];
      }
    }

    for (const { quantity: whole, reason, operator } of entries) {
      const quantity = whole * job.share;

      total = (total ?? 0) + quantity;

      const why = reason ?? 'No reason';

      byReason.set(why, (byReason.get(why) ?? 0) + quantity);

      for (const [key, rows] of byValue) {
        const during = values.get(key) ?? [];

        const only = during.length > 1 ? SHARED_JOB : (during[0] ?? 'Not set');

        const value = key === 'operator' && operator && during.includes(operator) ? operator : only;

        rows.set(value, (rows.get(value) ?? 0) + quantity);
      }
    }
  }

  return { total, byReason: [...byReason].map(([reason, quantity]) => ({ reason, quantity })), byValue };
}
