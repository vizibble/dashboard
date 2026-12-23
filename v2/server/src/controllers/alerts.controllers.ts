import {
  alertDetailSchema,
  alertEnabledSchema,
  alertEventSchema,
  alertInputSchema,
  alertPatchSchema,
  alertPreviewSchema,
  alertSummarySchema,
  saveAlertSchema,
  type AlertFrequency,
  type ParsedAlertInput,
} from '@vizibble/shared/alerts';
import type { Request, Response } from 'express';

import { renderAlertEmail } from '@/lib/alerts/alert-email';
import { lastFinishedPeriod } from '@/lib/alerts/alert-period';
import { enqueueInstantAlertCheck } from '@/lib/alerts/alert-schedule';
import { evaluateAlert, type EvaluatedRule } from '@/lib/alerts/evaluate-alert';
import { alertUrl, emailRuleOf, metricLabelOf } from '@/lib/alerts/run-alert';
import { resolveScope } from '@/lib/analytics/analytics-engine';
import { can } from '@/lib/auth/permissions';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { logger } from '@/lib/core/logger';
import { sendComposedMessage } from '@/lib/email/email';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { currentUserId } from '@/middleware/require-user';
import {
  findAlertQuery,
  insertAlertQuery,
  listAlertEventsQuery,
  listAlertsQuery,
  removeAlertQuery,
  replaceAlertQuery,
  setAlertEnabledQuery,
  type AlertEventRow,
  type AlertRuleDetail,
  type AlertRuleRow,
} from '@/models/alerts.models';
import {
  findCalendarQuery,
  findOrganisationBrandingQuery,
  findUserEmailQuery,
} from '@/models/organisation.models';
import { findCatalogueEntryByKeyQuery } from '@/models/templates.models';

const toNumber = (value: string | null) => (value === null ? null : Number(value));

function presentSummary(
  rule: AlertRuleRow & { firingCount: number; recipientCount: number; lastTriggeredAt: Date | null },
  canEdit: boolean,
) {
  return {
    id: rule.id,
    name: rule.name,
    enabled: rule.pausedAt === null,
    metricKey: rule.metricKey,
    operator: rule.operator,
    threshold: toNumber(rule.threshold),
    frequency: rule.frequency,
    calculation: rule.calculation,
    recipientCount: rule.recipientCount,
    firingCount: rule.firingCount,
    lastTriggeredAt: rule.lastTriggeredAt,
    canEdit,
    updatedAt: rule.updatedAt,
  };
}

async function presentDetail(rule: AlertRuleDetail, canEdit: boolean) {
  const summary = (await listAlertsQuery(rule.organizationId)).find((row) => row.id === rule.id);

  return {
    ...presentSummary(
      {
        ...rule,
        firingCount: summary?.firingCount ?? 0,
        recipientCount: rule.recipients.length,
        lastTriggeredAt: summary?.lastTriggeredAt ?? null,
      },
      canEdit,
    ),
    sources: rule.sources,
    recipients: rule.recipients,
  };
}

function presentEvent(event: AlertEventRow) {
  return {
    id: event.id,
    kind: event.kind,
    deviceId: event.deviceId,
    deviceName: event.deviceName,
    value: toNumber(event.value),
    text: event.valueText,
    threshold: toNumber(event.threshold),
    periodFrom: event.periodFrom,
    periodTo: event.periodTo,
    occurredAt: event.occurredAt,
    notifiedAt: event.notifiedAt,
  };
}

async function alertOrThrow(req: Request) {
  const id = uuidParam(req.params.alertId, 'alert id');

  const rule = await findAlertQuery(id, currentOrganisationId(req));

  if (!rule) {
    throw new ApiError(404, 'Alert not found.');
  }

  return rule;
}

async function sendDetail(req: Request, res: Response, id: string, status = 200) {
  const rule = await findAlertQuery(id, currentOrganisationId(req));

  if (!rule) {
    throw new ApiError(404, 'Alert not found.');
  }

  return sendData(res, await presentDetail(rule, can(req, { alert: ['update'] })), status, alertDetailSchema);
}

/** Only what a device holds can be watched for a new value, and that is all it can be watched for. */
async function assertWatchable(organisationId: string, input: ParsedAlertInput) {
  const entry = await findCatalogueEntryByKeyQuery(input.metric_key, organisationId);

  if ((entry?.kind === 'context' && entry.recorded_on === 'device') !== (input.operator === 'changed')) {
    throw new ApiError(400, 'Job details can be watched for a change, and readings for a limit.');
  }
}

/** A new or resumed rule on a change first notes what each device has now, so the next change counts. */
function checkSoon(organisationId: string) {
  enqueueInstantAlertCheck(organisationId).catch((error: unknown) =>
    logger.error('Could not queue an instant alert check', { error }),
  );
}

/** Every device, location and template a rule watches must belong to the organisation. */
async function assertSourcesInOrganisation(organisationId: string, input: ParsedAlertInput) {
  if (input.sources.length === 0) {
    return;
  }
  const ids = (key: 'device_id' | 'location_id' | 'template_id') => [
    ...new Set(input.sources.map((source) => source[key]).filter((id): id is string => !!id)),
  ];

  await resolveScope(organisationId, {
    device_ids: ids('device_id'),
    location_ids: ids('location_id'),
    template_ids: ids('template_id'),
    include_child_locations: true,
  });
}

type CheckableRule = EvaluatedRule & Parameters<typeof emailRuleOf>[0];

/** A draft in the shape the evaluator and email read, as if it were a saved rule. */
function asRule(input: ParsedAlertInput): CheckableRule {
  return {
    name: input.name,
    metricKey: input.metric_key,
    operator: input.operator,
    threshold: input.threshold === null ? null : String(input.threshold),
    frequency: input.frequency,
    calculation: input.calculation,
    sources: input.sources,
  };
}

/** A saved rule back in input form, so a partial edit can be merged into it and re-checked. */
function asInput(rule: AlertRuleDetail) {
  return {
    name: rule.name,
    enabled: rule.pausedAt === null,
    sources: rule.sources,
    metric_key: rule.metricKey,
    operator: rule.operator,
    threshold: toNumber(rule.threshold),
    frequency: rule.frequency,
    calculation: rule.calculation,
  };
}

/**
 * Checks a rule against current data and renders the email it would send. When no device
 * meets the condition, the first few devices stand in so the email can still be seen.
 */
async function sampleEmail(
  organisationId: string,
  rule: CheckableRule,
  options: { test?: boolean; preview?: boolean; alertId?: string } = {},
) {
  const [calendar, organisation] = await Promise.all([
    findCalendarQuery(organisationId),
    findOrganisationBrandingQuery(organisationId),
  ]);

  // A periodic alert is shown with its latest finished period, as the real check would judge it.
  const period =
    rule.frequency === 'instant'
      ? null
      : await lastFinishedPeriod(rule.frequency as Exclude<AlertFrequency, 'instant'>, calendar);

  const { checks, metric } = await evaluateAlert(rule, calendar, period);

  const meeting = checks.filter((check) => check.meets);

  const shown = meeting.length > 0 ? meeting : checks.slice(0, 3);

  const email = await renderAlertEmail({
    kind: 'triggered',
    rule: emailRuleOf(rule),
    metric: metric
      ? { label: metric.label, unit: metric.symbol ?? metric.unit }
      : await metricLabelOf(
          organisationId,
          rule.metricKey,
          shown.map((check) => check.deviceId),
        ),
    devices: shown.map((check) => ({ name: check.deviceName, value: check.value, text: check.text })),
    checkedAt: new Date(),
    period,
    organisationName: organisation.name,
    organisationLogo: organisation.logo,
    organisationEmailLogo: organisation.emailLogo,
    timezone: calendar.timezone,
    alertUrl: alertUrl(options.alertId ?? ''),
    preview: options.preview,
    test: options.test,
  });

  return { email, checks };
}

async function saveAndRespond(req: Request, res: Response, id: string | null, input: ParsedAlertInput) {
  const organisationId = currentOrganisationId(req);

  await assertSourcesInOrganisation(organisationId, input);
  await assertWatchable(organisationId, input);
  if (id) {
    await replaceAlertQuery(id, organisationId, input);
  }
  const savedId = id ?? (await insertAlertQuery(organisationId, currentUserId(req), input));

  checkSoon(organisationId);

  return sendDetail(req, res, savedId, id ? 200 : 201);
}

export async function listAlertsController(req: Request, res: Response) {
  const rows = await listAlertsQuery(currentOrganisationId(req));

  const canEdit = can(req, { alert: ['update'] });

  return sendData(
    res,
    rows.map((row) => presentSummary(row, canEdit)),
    200,
    alertSummarySchema.array(),
  );
}

export async function getAlertController(req: Request, res: Response) {
  const rule = await alertOrThrow(req);

  return sendData(res, await presentDetail(rule, can(req, { alert: ['update'] })), 200, alertDetailSchema);
}

export async function createAlertController(req: Request, res: Response) {
  return saveAndRespond(req, res, null, parse(saveAlertSchema, body(req)));
}

export async function updateAlertController(req: Request, res: Response) {
  const current = await alertOrThrow(req);

  return saveAndRespond(req, res, current.id, parse(saveAlertSchema, body(req)));
}

/** Edits a rule while keeping its recipients as saved (AI channels). */
export async function patchAlertController(req: Request, res: Response) {
  const current = await alertOrThrow(req);

  const changes = parse(alertPatchSchema, body(req));

  const input = parse(saveAlertSchema, { ...asInput(current), ...changes, recipients: current.recipients });

  return saveAndRespond(req, res, current.id, input);
}

export async function setAlertEnabledController(req: Request, res: Response) {
  const id = uuidParam(req.params.alertId, 'alert id');

  const { enabled } = parse(alertEnabledSchema, body(req));

  const row = await setAlertEnabledQuery(id, currentOrganisationId(req), enabled);

  if (!row) {
    throw new ApiError(404, 'Alert not found.');
  }
  if (enabled) {
    checkSoon(currentOrganisationId(req));
  }

  return sendDetail(req, res, id);
}

export async function deleteAlertController(req: Request, res: Response) {
  const id = uuidParam(req.params.alertId, 'alert id');

  const row = await removeAlertQuery(id, currentOrganisationId(req));

  if (!row) {
    throw new ApiError(404, 'Alert not found.');
  }

  return res.status(204).end();
}

export async function listAlertEventsController(req: Request, res: Response) {
  const rule = await alertOrThrow(req);

  const events = await listAlertEventsQuery(rule.id, rule.organizationId);

  return sendData(res, events.map(presentEvent), 200, alertEventSchema.array());
}

/** Checks a draft against current data and returns the email it would send. */
export async function previewAlertController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const input = parse(alertInputSchema, body(req));

  await assertSourcesInOrganisation(organisationId, input);
  await assertWatchable(organisationId, input);
  const { email, checks } = await sampleEmail(organisationId, asRule(input), { preview: true });

  return sendData(
    res,
    {
      subject: email.subject,
      html: email.html,
      devices: checks.map((check) => ({
        deviceId: check.deviceId,
        deviceName: check.deviceName,
        value: check.value,
        text: check.text,
        meetsCondition: check.meets,
      })),
    },
    200,
    alertPreviewSchema,
  );
}

/** Sends the saved alert's email, marked as a test, to the signed-in user only. */
export async function testAlertController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const rule = await alertOrThrow(req);

  const to = await findUserEmailQuery(currentUserId(req));

  if (!to) {
    throw new ApiError(400, 'Your account has no email address.');
  }
  const { email } = await sampleEmail(organisationId, rule, { test: true, alertId: rule.id });

  try {
    await sendComposedMessage({
      senderName: null,
      to: [to],
      cc: [],
      bcc: [],
      subject: email.subject,
      html: email.html,
      text: email.text,
      manageUrl: alertUrl(rule.id),
      attachments: [],
    });
  } catch (error) {
    logger.error('Test alert email failed', { error });
    throw new ApiError(502, "The test email couldn't be sent. Try again in a moment.");
  }

  return res.status(204).end();
}
