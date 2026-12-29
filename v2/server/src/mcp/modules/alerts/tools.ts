import { describeAlertCondition, deviceStateMetric } from '@vizibble/shared/alerts';
import { z } from 'zod';

import { defineTool, type ToolContext } from '@/mcp/server/define-tool';
import {
  coverageText,
  idInput,
  metricKeyInput,
  organisationIdInput,
  resolveOrganisation,
} from '@/mcp/server/results';
import {
  alertCalculations,
  alertFrequencies,
  alertOperators,
  defaultCalculation,
  type AlertDetail,
} from '@/mcp/upstream/schemas';
import { assistTools } from './assist';

/**
 * Alerts: a parameter crossing a limit or a job detail changing, checked on every new reading or
 * once per finished hour, day or week. Alerts created or edited here notify only the
 * person asking: the main server enforces that and keeps saved recipients on edit, so a model
 * steered by hostile text cannot point an alert at another inbox.
 */

function conditionText(
  alert: Pick<AlertDetail, 'metric_key' | 'operator' | 'threshold' | 'frequency' | 'calculation'>,
) {
  return describeAlertCondition(
    alert,
    deviceStateMetric(alert.metric_key) ?? { label: alert.metric_key, unit: null },
  );
}

async function alertName(ctx: ToolContext, organisationId: string, alertId: string) {
  try {
    return (await ctx.api.alert(ctx.delegation, organisationId, alertId)).name;
  } catch {
    return 'this alert';
  }
}

const listAlerts = defineTool({
  name: 'list_alerts',
  title: 'List alerts',
  description:
    'Lists the alert rules in the organisation: condition, whether each is enabled, how many devices are firing now and when it last triggered.',
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const alerts = await ctx.api.alerts(ctx.delegation, organisationId);

    return {
      alerts: alerts.map((a) => ({
        id: a.id,
        name: a.name,
        enabled: a.enabled,
        condition: conditionText(a),
        firing_now: a.firing_count,
        recipient_count: a.recipient_count,
        last_triggered: a.last_triggered_at?.toISOString() ?? null,
      })),
    };
  },
});

function watchedSource(s: {
  device_id?: string | null;
  location_id?: string | null;
  template_id?: string | null;
}) {
  if (s.device_id) {
    return { device_id: s.device_id };
  }
  if (s.location_id) {
    return { location_id: s.location_id, includes_sub_locations: true };
  }

  return { template_id: s.template_id };
}

const getAlert = defineTool({
  name: 'get_alert',
  title: 'Alert details',
  description:
    'Describes one alert rule: condition, what it watches (devices, locations, templates, or every device), recipients and whether it also emails on recovery.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      alert_id: idInput('Alert'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const a = await ctx.api.alert(ctx.delegation, organisationId, input.alert_id);

    return {
      id: a.id,
      name: a.name,
      enabled: a.enabled,
      condition: conditionText(a),
      watches: a.sources.length ? a.sources.map(watchedSource) : 'every device in the organisation',
      recipients: a.recipients,
      firing_now: a.firing_count,
    };
  },
});

const listAlertEvents = defineTool({
  name: 'list_alert_events',
  title: 'Alert history',
  description:
    "Recent triggered and resolved events of one alert (newest first): which device, the value and when. Use for 'when did this last fire' or 'which device keeps triggering it'.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      alert_id: idInput('Alert'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const events = await ctx.api.alertEvents(ctx.delegation, organisationId, input.alert_id);

    return {
      events: events.slice(0, 20).map((e) => ({
        kind: e.kind,
        device: e.device_name,
        device_id: e.device_id,
        value: e.value ?? e.text,
        threshold: e.threshold,
        at: e.occurred_at.toISOString(),
        emailed: e.notified_at !== null,
      })),
    };
  },
});

const watchFields = {
  device_ids: z.array(z.uuid()).max(20).optional(),
  location_ids: z.array(z.uuid()).max(10).optional().describe('Includes sub-locations.'),
  template_ids: z.array(z.uuid()).max(10).optional(),
};

function sourcesOf(input: { device_ids?: string[]; location_ids?: string[]; template_ids?: string[] }) {
  return [
    ...(input.device_ids ?? []).map((device_id) => ({ device_id })),
    ...(input.location_ids ?? []).map((location_id) => ({
      location_id,
    })),
    ...(input.template_ids ?? []).map((template_id) => ({ template_id })),
  ];
}

const hasWatch = (v: { device_ids?: string[]; location_ids?: string[]; template_ids?: string[] }) =>
  v.device_ids || v.location_ids || v.template_ids;

const createAlert = defineTool({
  name: 'create_alert',
  title: 'Create alert',
  access: 'write',
  description:
    "Creates an alert, e.g. 'tell me when temperature goes above 8'. Needs metric_key, operator and threshold in the metric's own unit (check it with list_device_metrics). For a device that goes quiet or stops too long use metric_key minutes_without_data or minutes_stopped with a threshold in minutes. To be told when a job detail changes ('when the item changes on Press 2') use operator 'changed' with a key from get_context (item, operator…), no threshold and frequency instant. frequency says when it is checked: 'instant' (default) on every new reading, or 'hourly', 'daily' or 'weekly' on each finished period. calculation says what is compared: 'latest' for instant alerts; for the others avg (default), min, max or sum of the period. Devices are emailed when they start and stop meeting the condition. It emails ONLY the user asking (other recipients must be added in the Vizibble dashboard). Omit all of device_ids, location_ids and template_ids to watch every device. Resolve names to ids first.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: z.string().trim().min(1).max(160),
      metric_key: metricKeyInput,
      operator: z.enum(alertOperators).default('above'),
      threshold: z.number().finite().nullable().default(null).describe('Leave out only for changed.'),
      frequency: z.enum(alertFrequencies).default('instant'),
      calculation: z.enum(alertCalculations).optional(),
      ...watchFields,
    })
    .strict()
    .refine(
      (v) =>
        ((v.calculation ?? defaultCalculation(v.frequency)) === 'latest') === (v.frequency === 'instant'),
      {
        message:
          'An instant alert compares the latest reading; hourly, daily and weekly alerts use avg, min, max or sum.',
      },
    ),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const me = await ctx.api.me(ctx.delegation);

    const calculation = input.calculation ?? defaultCalculation(input.frequency);

    return `Create alert "${input.name}": ${conditionText({ ...input, calculation })}, watching ${await coverageText(ctx, organisationId, input)}, emailed to you (${me.user.email}).`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const me = await ctx.api.me(ctx.delegation);

    const alert = await ctx.api.createAlert(ctx.delegation, organisationId, {
      name: input.name,
      metric_key: input.metric_key,
      operator: input.operator,
      threshold: input.threshold,
      frequency: input.frequency,
      calculation: input.calculation ?? defaultCalculation(input.frequency),
      sources: sourcesOf(input),
      recipients: [me.user.email],
    });

    return {
      created: {
        id: alert.id,
        name: alert.name,
        condition: conditionText(alert),
        emailed_to: me.user.email,
      },
    };
  },
});

type ConditionInput = Partial<
  Pick<AlertDetail, 'metric_key' | 'operator' | 'threshold' | 'frequency' | 'calculation'>
>;

/** The condition fields to send, with those that must follow from another one. */
function conditionChanges({ metric_key, operator, threshold, frequency, calculation }: ConditionInput) {
  const given = Object.fromEntries(
    Object.entries({ metric_key, operator, threshold, frequency, calculation }).filter(
      ([, value]) => value !== undefined,
    ),
  ) as ConditionInput;

  if (operator === 'changed') {
    return { ...given, threshold: null, frequency: 'instant' as const, calculation: 'latest' as const };
  }

  return frequency && !calculation ? { ...given, calculation: defaultCalculation(frequency) } : given;
}

const updateAlert = defineTool({
  name: 'update_alert',
  title: 'Edit alert',
  access: 'write',
  description:
    "Changes an existing alert's name, condition (parameter, limit, how often it is checked, what is compared) or what it watches. Send only what changes. Operator 'changed' (a job detail gets a new value) goes with a key from get_context and drops the limit. Changing frequency without calculation resets calculation to its default (latest for instant, avg otherwise). Recipients never change here (use the Vizibble dashboard). Sending any of device_ids, location_ids or template_ids REPLACES everything the alert watches, so include all that should stay; send none to leave it unchanged. Resolve names to ids first.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      alert_id: idInput('Alert'),
      name: z.string().trim().min(1).max(160).optional(),
      metric_key: metricKeyInput.optional(),
      operator: z.enum(alertOperators).optional(),
      threshold: z.number().finite().optional(),
      frequency: z.enum(alertFrequencies).optional(),
      calculation: z.enum(alertCalculations).optional(),
      ...watchFields,
    })
    .strict()
    .refine(
      (v) =>
        v.name ||
        v.metric_key ||
        v.operator ||
        v.threshold !== undefined ||
        v.frequency ||
        v.calculation ||
        hasWatch(v),
      { message: 'Say what to change.' },
    ),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const alert = await ctx.api.alert(ctx.delegation, organisationId, input.alert_id);

    const changes = conditionChanges(input);

    const parts = [
      input.name && `rename to "${input.name}"`,
      Object.keys(changes).length > 0 &&
        `condition from "${conditionText(alert)}" to "${conditionText({ ...alert, ...changes })}"`,
      hasWatch(input) && `watch only ${await coverageText(ctx, organisationId, input)}`,
    ].filter(Boolean);

    return `Edit alert "${alert.name}": ${parts.join(', ')}. Its recipients stay the same.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const changes: Record<string, unknown> = conditionChanges(input);

    if (input.name) {
      changes.name = input.name;
    }
    if (hasWatch(input)) {
      changes.sources = sourcesOf(input);
    }
    const alert = await ctx.api.updateAlert(ctx.delegation, organisationId, input.alert_id, changes);

    return {
      updated: {
        id: alert.id,
        name: alert.name,
        condition: conditionText(alert),
      },
    };
  },
});

const setAlertEnabled = defineTool({
  name: 'set_alert_enabled',
  title: 'Pause or resume alert',
  access: 'write',
  description: 'Pauses an alert (it stops checking and emailing) or resumes it. Nothing is deleted.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      alert_id: idInput('Alert'),
      enabled: z.boolean().describe('true resumes, false pauses.'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const name = await alertName(ctx, organisationId, input.alert_id);

    return input.enabled
      ? `Resume alert "${name}": it will check and email its recipients again.`
      : `Pause alert "${name}": it stops checking and emailing until resumed.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const alert = await ctx.api.setAlertEnabled(
      ctx.delegation,
      organisationId,
      input.alert_id,
      input.enabled,
    );

    return {
      updated: { id: alert.id, name: alert.name, enabled: alert.enabled },
    };
  },
});

const deleteAlert = defineTool({
  name: 'delete_alert',
  title: 'Delete alert',
  access: 'write',
  description:
    'Permanently deletes an alert and its history. Telemetry is not affected. Offer set_alert_enabled (pause) first if the user may want it back.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      alert_id: idInput('Alert'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Permanently delete alert "${await alertName(ctx, organisationId, input.alert_id)}" and its history.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteAlert(ctx.delegation, organisationId, input.alert_id);

    return { deleted: input.alert_id };
  },
});

export const tools = [
  listAlerts,
  getAlert,
  listAlertEvents,
  createAlert,
  updateAlert,
  setAlertEnabled,
  deleteAlert,
  ...assistTools,
];
