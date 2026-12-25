import {
  deviceStateMetric,
  type AlertCalculation,
  type AlertEventKind,
  type AlertFrequency,
  type AlertOperator,
} from '@vizibble/shared/alerts';

import { renderAlertEmail, type AlertEmailRule } from '@/lib/alerts/alert-email';
import { lastFinishedPeriod } from '@/lib/alerts/alert-period';
import { enqueueAlertNotification, ensureAlertSweep } from '@/lib/alerts/alert-schedule';
import { evaluateAlert } from '@/lib/alerts/evaluate-alert';
import type { Calendar } from '@/lib/analytics/time-range';
import { env } from '@/lib/config/env';
import { logger } from '@/lib/core/logger';
import { sendComposedMessage, type AlertJob } from '@/lib/email/email';
import { sendPush } from '@/lib/push/send-push';
import {
  applyEvaluationQuery,
  findAlertQuery,
  listEnabledAlertsQuery,
  listPendingEventsQuery,
  markEventsNotifiedQuery,
  recordChangesQuery,
  type AlertEventRow,
  type AlertRuleDetail,
  type AlertRuleRow,
  type CheckedPeriod,
} from '@/models/alerts.models';
import { discoverMetricsQuery } from '@/models/analytics.models';
import { findCalendarQuery, findOrganisationBrandingQuery } from '@/models/organisation.models';
import { findCatalogueEntryByKeyQuery } from '@/models/templates.models';

export function alertUrl(ruleId: string) {
  return new URL(`/alerts/${ruleId}`, env.FRONTEND_URL).toString();
}

/** The rule as the email and its wording need it. */
export function emailRuleOf(
  rule: Pick<AlertRuleRow, 'name' | 'operator' | 'threshold' | 'frequency' | 'calculation'>,
): AlertEmailRule {
  return {
    name: rule.name,
    operator: rule.operator as AlertOperator,
    threshold: rule.threshold === null ? null : Number(rule.threshold),
    frequency: rule.frequency as AlertFrequency,
    calculation: rule.calculation as AlertCalculation,
  };
}

/** The metric's display name and unit, from the devices that report it, or a job detail's own name. */
export async function metricLabelOf(organisationId: string, metricKey: string, deviceIds: string[]) {
  const state = deviceStateMetric(metricKey);

  if (state) {
    return { label: state.label, unit: state.unit };
  }
  const metrics = deviceIds.length > 0 ? await discoverMetricsQuery(deviceIds) : [];

  const metric = metrics.find((candidate) => candidate.key === metricKey);

  const label = metric?.label ?? (await findCatalogueEntryByKeyQuery(metricKey, organisationId))?.label;

  return { label: label ?? metricKey, unit: metric?.symbol ?? metric?.unit ?? null };
}

/** One email for the devices that started alerting, one for those back to normal. */
async function notify(rule: AlertRuleDetail, events: AlertEventRow[]) {
  const byKind = (kind: AlertEventKind) =>
    events.filter((event) => event.kind === kind).map((event) => event.id);

  for (const eventIds of [byKind('triggered'), byKind('resolved')]) {
    if (eventIds.length > 0) {
      await enqueueAlertNotification({
        type: 'alert-notify',
        ruleId: rule.id,
        organisationId: rule.organizationId,
        eventIds,
      });
    }
  }
}

/**
 * Checks each rule: instant rules read the newest values; hourly, daily and weekly rules judge
 * the latest finished period, once. One bad rule (a deleted parameter, say) must not stop the others.
 */
async function checkRules(rules: AlertRuleDetail[]) {
  const calendars = new Map<string, Calendar>();

  const periods = new Map<string, Promise<CheckedPeriod>>();

  const failures: string[] = [];

  for (const rule of rules) {
    try {
      let calendar = calendars.get(rule.organizationId);

      if (!calendar) {
        calendar = await findCalendarQuery(rule.organizationId);
        calendars.set(rule.organizationId, calendar);
      }
      let period: CheckedPeriod | null = null;

      if (rule.frequency !== 'instant') {
        const key = `${rule.organizationId}:${rule.frequency}`;

        const cached =
          periods.get(key) ??
          lastFinishedPeriod(rule.frequency as Exclude<AlertFrequency, 'instant'>, calendar);

        periods.set(key, cached);
        period = await cached;
        if (rule.lastPeriodEnd && rule.lastPeriodEnd >= period.to) {
          continue;
        }
      }
      const { checks } = await evaluateAlert(rule, calendar, period);

      await notify(
        rule,
        rule.operator === 'changed'
          ? await recordChangesQuery(rule, checks)
          : await applyEvaluationQuery(rule, checks, period),
      );
    } catch (error) {
      failures.push(`${rule.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) {
    logger.error('Alert checks failed', { failures });
  }
}

/** Emails the events of one check, then marks them sent. Already-sent events are skipped. */
async function sendNotification(data: Extract<AlertJob, { type: 'alert-notify' }>) {
  const rule = await findAlertQuery(data.ruleId, data.organisationId);

  if (!rule) {
    return;
  }
  const events = await listPendingEventsQuery(rule.id, data.eventIds);

  const [first] = events;

  if (!first) {
    return;
  }
  if (rule.recipients.length === 0) {
    await markEventsNotifiedQuery(events.map((event) => event.id));

    return;
  }

  const deviceIds = events.flatMap((event) => (event.deviceId ? [event.deviceId] : []));

  const [calendar, organisation, metric] = await Promise.all([
    findCalendarQuery(rule.organizationId),
    findOrganisationBrandingQuery(rule.organizationId),
    metricLabelOf(rule.organizationId, rule.metricKey, deviceIds),
  ]);

  const email = await renderAlertEmail({
    kind: first.kind as AlertEventKind,
    rule: emailRuleOf(rule),
    metric,
    devices: events.map((event) => ({
      name: event.deviceName,
      value: event.value === null ? null : Number(event.value),
      text: event.valueText,
    })),
    checkedAt: first.occurredAt,
    period: first.periodFrom && first.periodTo ? { from: first.periodFrom, to: first.periodTo } : null,
    organisationName: organisation.name,
    organisationLogo: organisation.logo,
    organisationEmailLogo: organisation.emailLogo,
    timezone: calendar.timezone,
    alertUrl: alertUrl(rule.id),
  });

  await sendComposedMessage({
    senderName: null,
    to: rule.recipients,
    cc: [],
    bcc: [],
    subject: email.subject,
    html: email.html,
    text: email.text,
    manageUrl: alertUrl(rule.id),
    attachments: [],
  });
  await markEventsNotifiedQuery(events.map((event) => event.id));
  await sendPush(rule.organizationId, rule.recipients, {
    title: first.kind === 'resolved' ? `${rule.name}: back to normal` : rule.name,
    body: events.map((event) => event.deviceName).join(', '),
    data: { alertId: rule.id },
  });
}

export async function runAlertJob(data: AlertJob) {
  switch (data.type) {
    case 'alert-sweep':
      return checkRules(await listEnabledAlertsQuery({ frequency: 'periodic' }));
    case 'alert-instant':
      return checkRules(
        await listEnabledAlertsQuery({ organisationId: data.organisationId, frequency: 'instant' }),
      );
    case 'alert-notify':
      return sendNotification(data);
  }
}

export async function startAlertSweep() {
  await ensureAlertSweep();
  logger.info('Alert sweep started');
}
