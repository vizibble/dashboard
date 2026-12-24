import { deviceStateMetrics, type AlertSource, type ParsedAlertInput } from '@vizibble/shared/alerts';
import { and, asc, desc, eq, inArray, isNull, ne, notInArray, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { alertEvent, alertRule, alertRuleRecipient, alertState, target } from '@/db/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AlertRuleRow = typeof alertRule.$inferSelect;
export type AlertEventRow = typeof alertEvent.$inferSelect;

export type AlertRuleDetail = AlertRuleRow & {
  sources: Required<AlertSource>[];
  recipients: string[];
};

// Reading

async function sourcesAndRecipients(ruleIds: string[]) {
  if (ruleIds.length === 0) {
    return { sources: new Map<string, Required<AlertSource>[]>(), recipients: new Map<string, string[]>() };
  }
  const [sourceRows, recipientRows] = await Promise.all([
    db.select().from(target).where(inArray(target.alertRuleId, ruleIds)),
    db
      .select()
      .from(alertRuleRecipient)
      .where(inArray(alertRuleRecipient.ruleId, ruleIds))
      .orderBy(asc(alertRuleRecipient.email)),
  ]);

  const sources = new Map<string, Required<AlertSource>[]>();

  for (const row of sourceRows) {
    const ruleId = row.alertRuleId;

    if (!ruleId) {
      continue;
    }
    let list = sources.get(ruleId);

    if (!list) {
      list = [];
      sources.set(ruleId, list);
    }
    list.push({
      device_id: row.deviceId,
      location_id: row.locationId,
      template_id: row.templateId,
    });
  }
  const recipients = new Map<string, string[]>();

  for (const row of recipientRows) {
    let list = recipients.get(row.ruleId);

    if (!list) {
      list = [];
      recipients.set(row.ruleId, list);
    }
    list.push(row.email);
  }

  return { sources, recipients };
}

function withDetails(rows: AlertRuleRow[], details: Awaited<ReturnType<typeof sourcesAndRecipients>>) {
  return rows.map((row) => ({
    ...row,
    sources: details.sources.get(row.id) ?? [],
    recipients: details.recipients.get(row.id) ?? [],
  }));
}

/** Rules with their firing device count and last trigger, for the list page. */
export async function listAlertsQuery(organisationId: string) {
  const rows = await db
    .select({
      rule: alertRule,
      firingCount: sql<number>`(select count(*)::int from ${alertState}
        where ${alertState.ruleId} = ${alertRule.id} and ${alertState.status} = 'firing')`,
      lastTriggeredAt: sql<Date | null>`(select max(${alertEvent.occurredAt}) from ${alertEvent}
        where ${alertEvent.ruleId} = ${alertRule.id} and ${alertEvent.kind} = 'triggered')`,
      recipientCount: sql<number>`(select count(*)::int from ${alertRuleRecipient}
        where ${alertRuleRecipient.ruleId} = ${alertRule.id})`,
    })
    .from(alertRule)
    .where(eq(alertRule.organizationId, organisationId))
    .orderBy(asc(alertRule.name));

  return rows.map((row) => ({
    ...row.rule,
    firingCount: row.firingCount,
    recipientCount: row.recipientCount,
    lastTriggeredAt: row.lastTriggeredAt ? new Date(row.lastTriggeredAt) : null,
  }));
}

export async function findAlertQuery(
  id: string,
  organisationId: string,
): Promise<AlertRuleDetail | undefined> {
  const [row] = await db
    .select()
    .from(alertRule)
    .where(and(eq(alertRule.id, id), eq(alertRule.organizationId, organisationId)))
    .limit(1);

  if (!row) {
    return undefined;
  }
  const [detail] = withDetails([row], await sourcesAndRecipients([row.id]));

  return detail;
}

/** Enabled rules with their sources and recipients, narrowed to one organisation or to periodic ones. */
export async function listEnabledAlertsQuery(
  filter: { organisationId?: string; frequency?: 'instant' | 'periodic' } = {},
) {
  const conditions = [isNull(alertRule.pausedAt)];

  if (filter.organisationId) {
    conditions.push(eq(alertRule.organizationId, filter.organisationId));
  }
  // "instant" runs when readings arrive; "periodic" is the minute sweep, which also checks what changes
  // without one: device state, and job details set by people or planned ahead.
  const stateKeys = deviceStateMetrics.map((metric) => metric.key);

  if (filter.frequency === 'instant') {
    conditions.push(eq(alertRule.frequency, 'instant'), notInArray(alertRule.metricKey, stateKeys));
  }
  if (filter.frequency === 'periodic') {
    const periodic = or(
      ne(alertRule.frequency, 'instant'),
      eq(alertRule.operator, 'changed'),
      inArray(alertRule.metricKey, stateKeys),
    );

    if (periodic) {
      conditions.push(periodic);
    }
  }
  const rows = await db
    .select()
    .from(alertRule)
    .where(and(...conditions));

  return withDetails(rows, await sourcesAndRecipients(rows.map((row) => row.id)));
}

export async function listAlertEventsQuery(ruleId: string, organisationId: string, limit = 100) {
  return db
    .select()
    .from(alertEvent)
    .where(and(eq(alertEvent.ruleId, ruleId), eq(alertEvent.organizationId, organisationId)))
    .orderBy(desc(alertEvent.occurredAt))
    .limit(limit);
}

// Writing

/** Pausing keeps the first pause time when the rule was already paused. */
const pausedAtFor = (enabled: boolean) => (enabled ? null : sql`coalesce(${alertRule.pausedAt}, now())`);

function ruleColumns(input: ParsedAlertInput) {
  return {
    name: input.name,
    metricKey: input.metric_key,
    operator: input.operator,
    threshold: input.threshold === null ? null : String(input.threshold),
    frequency: input.frequency,
    calculation: input.calculation,
    // An edited rule is judged afresh, starting with the next finished period.
    lastPeriodEnd: null,
  };
}

async function insertChildren(tx: Tx, organisationId: string, ruleId: string, input: ParsedAlertInput) {
  if (input.sources.length > 0) {
    await tx.insert(target).values(
      input.sources.map((source) => ({
        id: crypto.randomUUID(),
        organizationId: organisationId,
        alertRuleId: ruleId,
        deviceId: source.device_id ?? null,
        locationId: source.location_id ?? null,
        templateId: source.template_id ?? null,
      })),
    );
  }
  if (input.recipients.length > 0) {
    await tx.insert(alertRuleRecipient).values(
      input.recipients.map((email) => ({
        id: crypto.randomUUID(),
        organizationId: organisationId,
        ruleId,
        email,
      })),
    );
  }
}

export function insertAlertQuery(organisationId: string, userId: string, input: ParsedAlertInput) {
  return db.transaction(async (tx) => {
    const id = crypto.randomUUID();

    await tx.insert(alertRule).values({
      id,
      organizationId: organisationId,
      createdBy: userId,
      pausedAt: input.enabled ? null : new Date(),
      ...ruleColumns(input),
    });
    await insertChildren(tx, organisationId, id, input);

    return id;
  });
}

/**
 * Saving replaces the condition, sources and recipients together. Device states are cleared,
 * so the edited rule starts fresh instead of announcing "resolved" for the old condition.
 */
export function replaceAlertQuery(id: string, organisationId: string, input: ParsedAlertInput) {
  return db.transaction(async (tx) => {
    await tx
      .update(alertRule)
      .set({ ...ruleColumns(input), pausedAt: pausedAtFor(input.enabled) })
      .where(and(eq(alertRule.id, id), eq(alertRule.organizationId, organisationId)));
    await tx.delete(target).where(eq(target.alertRuleId, id));
    await tx.delete(alertRuleRecipient).where(eq(alertRuleRecipient.ruleId, id));
    await tx.delete(alertState).where(eq(alertState.ruleId, id));
    await insertChildren(tx, organisationId, id, input);
  });
}

/** Pausing also clears device states, so resuming starts fresh. */
export function setAlertEnabledQuery(id: string, organisationId: string, enabled: boolean) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(alertRule)
      .set({ pausedAt: pausedAtFor(enabled) })
      .where(and(eq(alertRule.id, id), eq(alertRule.organizationId, organisationId)))
      .returning({ id: alertRule.id });

    if (row && !enabled) {
      await tx.delete(alertState).where(eq(alertState.ruleId, id));
    }

    return row;
  });
}

export async function removeAlertQuery(id: string, organisationId: string) {
  const [row] = await db
    .delete(alertRule)
    .where(and(eq(alertRule.id, id), eq(alertRule.organizationId, organisationId)))
    .returning({ id: alertRule.id });

  return row;
}

// Evaluation

export type DeviceCheck = {
  deviceId: string;
  deviceName: string;
  /** The reading or summary. Null means nothing to judge, so state is left alone. */
  value: number | null;
  /** The job detail a rule on a change watches; null while nothing is set. */
  text: string | null;
  /** The alert condition holds. */
  meets: boolean;
};

export type CheckedPeriod = { from: Date; to: Date };

/**
 * Records one check of a rule and returns the events it caused. Runs under a per-rule
 * transaction lock, so two checks of the same rule never interleave: each device's change of
 * state, its event and (for periodic rules) the period marked as checked are written together,
 * exactly once. A device alerts when it meets the condition and resolves when it stops.
 */
export function applyEvaluationQuery(
  rule: Pick<AlertRuleRow, 'id' | 'organizationId' | 'threshold'>,
  checks: DeviceCheck[],
  period: CheckedPeriod | null = null,
) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`alert:${rule.id}`}))`);

    if (period) {
      // Another worker may have checked this period while this one waited for the lock.
      const [current] = await tx
        .select({ lastPeriodEnd: alertRule.lastPeriodEnd })
        .from(alertRule)
        .where(eq(alertRule.id, rule.id));

      if (!current || (current.lastPeriodEnd && current.lastPeriodEnd >= period.to)) {
        return [];
      }
      await tx.update(alertRule).set({ lastPeriodEnd: period.to }).where(eq(alertRule.id, rule.id));
    }

    const measured = checks.filter((check) => check.value !== null);

    if (measured.length === 0) {
      return [];
    }

    const previous = await tx
      .select({ deviceId: alertState.deviceId, status: alertState.status })
      .from(alertState)
      .where(
        and(
          eq(alertState.ruleId, rule.id),
          inArray(
            alertState.deviceId,
            measured.map((check) => check.deviceId),
          ),
        ),
      );

    const statusBy = new Map(previous.map((row) => [row.deviceId, row.status]));

    const now = new Date();

    const events: (typeof alertEvent.$inferInsert)[] = [];

    const states = measured.map((check) => {
      const before = statusBy.get(check.deviceId) ?? 'ok';

      const status = check.meets ? 'firing' : 'ok';

      if (status !== before) {
        events.push({
          id: crypto.randomUUID(),
          organizationId: rule.organizationId,
          ruleId: rule.id,
          deviceId: check.deviceId,
          deviceName: check.deviceName,
          kind: status === 'firing' ? 'triggered' : 'resolved',
          value: String(check.value),
          threshold: rule.threshold,
          periodFrom: period?.from ?? null,
          periodTo: period?.to ?? null,
          occurredAt: now,
        });
      }

      return {
        organizationId: rule.organizationId,
        ruleId: rule.id,
        deviceId: check.deviceId,
        status,
        value: String(check.value),
        changedAt: now,
        checkedAt: now,
      };
    });

    await tx
      .insert(alertState)
      .values(states)
      .onConflictDoUpdate({
        target: [alertState.ruleId, alertState.deviceId],
        set: {
          status: sql`excluded.status`,
          value: sql`excluded.value`,
          checkedAt: sql`excluded.checked_at`,
          changedAt: sql`case when ${alertState.status} <> excluded.status then excluded.changed_at else ${alertState.changedAt} end`,
        },
      });

    if (events.length === 0) {
      return [];
    }

    return tx.insert(alertEvent).values(events).returning();
  });
}

/**
 * Records one check of a rule that watches a job detail for a new value, and returns the events it caused.
 * The first look at a device only notes what it has. An empty value is not news: the last one is kept, so
 * the same item on the next job is no change.
 */
export function recordChangesQuery(rule: Pick<AlertRuleRow, 'id' | 'organizationId'>, checks: DeviceCheck[]) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`alert:${rule.id}`}))`);
    if (checks.length === 0) {
      return [];
    }
    const previous = await tx
      .select({ deviceId: alertState.deviceId, text: alertState.valueText })
      .from(alertState)
      .where(eq(alertState.ruleId, rule.id));

    const seen = new Map(previous.map((row) => [row.deviceId, row.text]));

    const now = new Date();

    const changed = checks.filter(
      ({ deviceId, text }) => text !== null && seen.has(deviceId) && seen.get(deviceId) !== text,
    );

    await tx
      .insert(alertState)
      .values(
        checks.map(({ deviceId, text }) => ({
          organizationId: rule.organizationId,
          ruleId: rule.id,
          deviceId,
          status: 'ok',
          valueText: text,
          changedAt: now,
          checkedAt: now,
        })),
      )
      .onConflictDoUpdate({
        target: [alertState.ruleId, alertState.deviceId],
        set: {
          valueText: sql`coalesce(excluded.value_text, ${alertState.valueText})`,
          checkedAt: sql`excluded.checked_at`,
          changedAt: sql`case when excluded.value_text <> ${alertState.valueText} then excluded.changed_at else ${alertState.changedAt} end`,
        },
      });
    if (changed.length === 0) {
      return [];
    }

    return tx
      .insert(alertEvent)
      .values(
        changed.map(({ deviceId, deviceName, text }) => ({
          id: crypto.randomUUID(),
          organizationId: rule.organizationId,
          ruleId: rule.id,
          deviceId,
          deviceName,
          kind: 'triggered',
          valueText: text,
          occurredAt: now,
        })),
      )
      .returning();
  });
}

/** Events of one notification that haven't been emailed yet. */
export function listPendingEventsQuery(ruleId: string, eventIds: string[]) {
  if (eventIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .select()
    .from(alertEvent)
    .where(
      and(eq(alertEvent.ruleId, ruleId), inArray(alertEvent.id, eventIds), isNull(alertEvent.notifiedAt)),
    )
    .orderBy(asc(alertEvent.deviceName));
}

/** Marks events emailed; already-marked events are left alone. */
export function markEventsNotifiedQuery(eventIds: string[]) {
  if (eventIds.length === 0) {
    return Promise.resolve();
  }

  return db
    .update(alertEvent)
    .set({ notifiedAt: new Date() })
    .where(and(inArray(alertEvent.id, eventIds), isNull(alertEvent.notifiedAt)));
}
