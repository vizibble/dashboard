import { contextValueSchema } from '@vizibble/shared/context';
import { z } from 'zod';

import { defineTool, type ToolContext } from '@/mcp/server/define-tool';
import {
  idInput,
  nameOf,
  organisationIdInput,
  periodInput,
  resolveOrganisation,
  timeRange,
} from '@/mcp/server/results';
import type { Activity } from '@/mcp/upstream/schemas';

const hours = (seconds: number) => Math.round((seconds / 3600) * 10) / 10;

const percent = (value: number | null) => (value === null ? null : Math.round(value * 1000) / 10);

const timeInput = z.iso.datetime({ offset: true });

/** What this device asks for on a stop, with the names each list offers. */
async function stopDetails(ctx: ToolContext, organisationId: string, deviceId: string) {
  const [context, lists] = await Promise.all([
    ctx.api.deviceContext(ctx.delegation, organisationId, deviceId),
    ctx.api.pickLists(ctx.delegation, organisationId),
  ]);

  return context.stop.map(({ key, label, required, uses_list }) => ({
    key,
    label,
    required,
    options: uses_list
      ? (lists.find((list) => list.key === key)?.options.map((option) => option.name) ?? [])
      : null,
  }));
}

/** The figures a model needs from an activity, without the minute-level timeline. */
function summary(activity: Activity) {
  return {
    hours: {
      running: hours(activity.totals.running),
      idle: hours(activity.totals.idle),
      off: hours(activity.totals.off),
      planned: hours(activity.totals.planned),
    },
    produced: activity.produced,
    rejected: activity.rejected,
    oee_percent: {
      oee: percent(activity.oee.oee),
      availability: percent(activity.oee.availability),
      performance: percent(activity.oee.performance),
      quality: percent(activity.oee.quality),
    },
    stops: activity.stops.slice(-20).map((stop) => ({
      state: stop.state,
      from: stop.from.toISOString(),
      to: stop.to.toISOString(),
      reason: stop.stop?.reason ?? null,
      details: stop.stop?.values.map(({ label, value }) => `${label}: ${value}`) ?? [],
    })),
    lost_hours_by_reason: activity.losses.map((loss) => ({
      reason: loss.reason,
      hours: hours(loss.seconds),
    })),
    rejects_by_reason: activity.rejects_by_reason,
    by_context: activity.by_context.map(({ key, value, running, produced, rejected }) => ({
      key,
      value,
      running_hours: hours(running),
      produced,
      rejected,
    })),
  };
}

export const getActivity = defineTool({
  name: 'get_activity',
  title: 'Running, stops and OEE',
  description:
    "How a device ran in a period: hours running / idle / off and planned (shift time), output, rejects (from job cards; null when none has a Rejected value) and rejects by reason, OEE with availability, performance and quality (percent), stops of 5+ minutes with their recorded reason, hours lost per stop reason, output per value of each context key (operator, item, grade…; includes overtime, unlike the output total), and what record_stop can fill in (stop_details). Defaults to today. needs_setup means the device's template has no running rule yet.",
  input: z
    .object({ organisation_id: organisationIdInput, device_id: idInput('Device'), ...periodInput })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const range = input.period || input.from ? timeRange(input) : { time_range: 'today' as const };

    const [activity, details] = await Promise.all([
      ctx.api.activity(ctx.delegation, organisationId, input.device_id, range),
      stopDetails(ctx, organisationId, input.device_id),
    ]);

    if (!activity.has_rule) {
      return {
        needs_setup: "This device's template has no running rule, so running and stops can't be worked out.",
      };
    }

    return {
      from: activity.from.toISOString(),
      to: activity.to.toISOString(),
      ...summary(activity),
      stop_details: details,
    };
  },
});

export const recordStop = defineTool({
  name: 'record_stop',
  title: 'Record why it stopped',
  access: 'write',
  description:
    "Records why a device stopped between two times ('power cut 2 to 3pm on Loom 3'), usually a stop from get_activity. `values` are keys from stop_details in get_activity (stop_reason, and any other the device asks for); fill every required one, and use only the names listed for keys with options. New names are added on the Shifts and lists page (dashboard_link page 'stop_reasons').",
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
      values: z
        .array(z.object({ key: z.string().trim().min(1).max(100), value: contextValueSchema }).strict())
        .min(1)
        .max(20),
      starts_at: timeInput,
      ends_at: timeInput,
      note: z.string().trim().max(500).optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const device = await nameOf('device', ctx, organisationId, input.device_id);

    return `Record "${input.values.map(({ value }) => value).join(', ')}" on "${device}" from ${input.starts_at} to ${input.ends_at}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const stop = await ctx.api.createStop(ctx.delegation, organisationId, input.device_id, {
      values: input.values,
      starts_at: new Date(input.starts_at).toISOString(),
      ends_at: new Date(input.ends_at).toISOString(),
      note: input.note,
    });

    return { recorded: { id: stop.id, values: stop.values } };
  },
});

export const tools = [getActivity, recordStop];
