import { attributeRejects } from '@/lib/activity/attribute-rejects';
import { buildActivity } from '@/lib/activity/build-activity';
import { ApiError } from '@/lib/core/http';
import {
  findRunRuleQuery,
  listDeviceStopsQuery,
  listOutputMinutesQuery,
  listRunMinutesQuery,
  listShiftWindowsQuery,
} from '@/models/activity.models';
import { listContextAtQuery, listContextChangesQuery } from '@/models/context.models';
import { listJobRejectFactsQuery } from '@/models/job-cards.models';

const MAX_DAYS = 31;

/**
 * Running / idle / off, output, stops and OEE of one device over [from, to), from its readings,
 * context and recorded stops. `timezone` turns on shift time; without it the whole range is planned.
 */
export async function deviceActivity(
  organisationId: string,
  deviceId: string,
  range: { from: Date; to: Date },
  timezone: string | null,
) {
  const rule = await findRunRuleQuery(deviceId, organisationId);

  if (!rule) {
    throw new ApiError(404, 'Device not found.');
  }
  // Never count the future.
  const to = new Date(Math.min(range.to.getTime(), Date.now()));

  const { from } = range;

  if (to.getTime() - from.getTime() > MAX_DAYS * 86_400_000) {
    throw new ApiError(400, `Activity covers at most ${MAX_DAYS} days.`);
  }
  const hasRule = Boolean(rule.metricKey && rule.rule);

  const offAfterMs = rule.offAfterMinutes * 60_000;

  const idleAfterMs = rule.idleAfterMinutes * 60_000;

  const [minutes, output, facts, shifts, inForce, changes, stops] = await Promise.all([
    hasRule && rule.metricKey
      ? listRunMinutesQuery(deviceId, rule.metricKey, from, to, Math.max(offAfterMs, idleAfterMs))
      : [],
    rule.outputKey ? listOutputMinutesQuery(deviceId, rule.outputKey, from, to) : null,
    listJobRejectFactsQuery(deviceId, from, to),
    timezone ? listShiftWindowsQuery(organisationId, timezone, from, to) : null,
    listContextAtQuery(deviceId, from),
    listContextChangesQuery(deviceId, from, to),
    listDeviceStopsQuery(deviceId, from, to),
  ]);

  const context = [...inForce, ...changes]
    .map((row) => ({ key: row.key, label: row.label, at: row.at, value: row.value_text ?? row.value_number }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());

  const jobs = facts.cards.map(({ id, startedAt, endedAt }) => {
    const rows = facts.context.filter((row) => row.card_id === id);

    // A job reaching outside the range gives it rejects in proportion to the time inside.
    const end = (endedAt ?? new Date()).getTime();

    const inside = Math.min(end, to.getTime()) - Math.max(startedAt.getTime(), from.getTime());

    return {
      share: Math.min(1, Math.max(0, inside) / Math.max(1, end - startedAt.getTime())),
      context: rows.flatMap((row) =>
        row.value_text === null ? [] : [{ key: row.key, value: row.value_text }],
      ),
      // Rows are oldest first, so the last total the device sent wins.
      deviceTotal: rows.findLast((row) => row.key === 'rejected')?.value_number ?? null,
      entries: facts.entries.filter((entry) => entry.card_id === id),
    };
  });

  const labels = new Map(
    [...context, ...facts.context.map((row) => ({ ...row, value: row.value_text }))].flatMap((row) =>
      typeof row.value === 'string' ? [[row.key, row.label] as const] : [],
    ),
  );

  const rejects = attributeRejects(jobs, [...labels.keys()]);

  const activity = buildActivity({
    from,
    to,
    rule: { kind: rule.rule ?? 'changes', threshold: rule.threshold, offAfterMs, idleAfterMs },
    minutes,
    output,
    outputInCounts: rule.outputKey === rule.metricKey,
    rejected: rejects.total,
    shifts,
    context,
    stops,
  });

  // Values with rejects but no running time in the range still get a row.
  const byContext = [...activity.by_context];

  for (const [key, values] of rejects.byValue) {
    for (const [value, rejected] of values) {
      const index = byContext.findIndex((row) => row.key === key && row.value === value);

      const row = byContext[index];

      if (row) {
        byContext[index] = { ...row, rejected };
      } else {
        byContext.push({ key, label: labels.get(key) ?? key, value, running: 0, produced: null, rejected });
      }
    }
  }

  const positions = new Map([...inForce, ...changes, ...facts.context].map((row) => [row.key, row.position]));

  byContext.sort((a, b) => (positions.get(a.key) ?? 0) - (positions.get(b.key) ?? 0));

  return { ...activity, by_context: byContext, has_rule: hasRule, rejects_by_reason: rejects.byReason };
}
