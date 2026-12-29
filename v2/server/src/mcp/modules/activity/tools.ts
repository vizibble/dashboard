import { contextValueSchema } from '@vizibble/shared/context';
import { z } from 'zod';

import { comparePerformance } from '@/mcp/modules/activity/compare';
import { defineTool, ToolError, type ToolContext } from '@/mcp/server/define-tool';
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

const MAX_STOPS = 20;

/** The stops that matter most when there are too many to list, in time order. */
function longestStops(activity: Activity) {
  return [...activity.stops]
    .sort((a, b) => b.to.getTime() - b.from.getTime() - (a.to.getTime() - a.from.getTime()))
    .slice(0, MAX_STOPS)
    .sort((a, b) => a.from.getTime() - b.from.getTime());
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
    stops_total: activity.stops.length,
    stops_not_shown: Math.max(0, activity.stops.length - MAX_STOPS) || undefined,
    stops: longestStops(activity).map((stop) => ({
      stop_id: stop.stop?.id,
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
    "How a device ran in a period: hours running / idle / off and planned (shift time), output, rejects (from job cards; null when none has a Rejected value) and rejects by reason, OEE with availability, performance and quality (percent), stops of 5+ minutes (the 20 longest) with their recorded reason and stop_id, hours lost per stop reason, output per value of each context key (operator, item, grade…; includes overtime, unlike the output total), and what record_stop can fill in (stop_details). Defaults to today. needs_setup means the device's template has no running rule yet.",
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
    "Records why a device stopped between two times ('power cut 2 to 3pm on Loom 3'), usually a stop from get_activity. `values` are keys from stop_details in get_activity (stop_reason, and any other the device asks for); fill every required one, and use only the names listed for keys with options. To add a new name use save_list_entry. To change a recorded stop use update_stop.",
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

const stopInput = {
  organisation_id: organisationIdInput,
  device_id: idInput('Device'),
  stop_id: z.uuid().describe('stop_id from get_activity.'),
};

/** Names a recorded stop by what it says, so nobody approves an id. */
async function describeStop(ctx: ToolContext, organisationId: string, deviceId: string, stopId: string) {
  const [device, activity] = await Promise.all([
    nameOf('device', ctx, organisationId, deviceId),
    ctx.api.activity(ctx.delegation, organisationId, deviceId, { time_range: '30d' }).catch(() => null),
  ]);

  const stop = activity?.stops.find((s) => s.stop?.id === stopId)?.stop;

  return stop
    ? `the stop on "${device}" from ${stop.starts_at.toISOString()} to ${stop.ends_at.toISOString()} (${stop.reason ?? 'no reason'})`
    : `a recorded stop on "${device}"`;
}

export const updateStop = defineTool({
  name: 'update_stop',
  title: 'Edit a recorded stop',
  access: 'write',
  description:
    'Corrects a recorded stop: its reason or other values, its times or its note. Only what is given changes.',
  input: z
    .object({
      ...stopInput,
      values: z
        .array(z.object({ key: z.string().trim().min(1).max(100), value: contextValueSchema }).strict())
        .max(20)
        .optional(),
      starts_at: timeInput.optional(),
      ends_at: timeInput.optional(),
      note: z.string().trim().max(500).nullable().optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const changes = [
      ...(input.values ?? []).map(({ key, value }) => `${key} → ${value ?? 'empty'}`),
      input.starts_at && `start → ${input.starts_at}`,
      input.ends_at && `end → ${input.ends_at}`,
      input.note !== undefined && `note → ${input.note ?? 'empty'}`,
    ].filter(Boolean);

    return `Change ${await describeStop(ctx, organisationId, input.device_id, input.stop_id)}: ${changes.join(', ')}.`;
  },
  async run(input, ctx) {
    const { organisation_id: requested, device_id: _device, stop_id: stopId, ...changes } = input;

    if (Object.values(changes).every((value) => value === undefined)) {
      throw new ToolError('invalid_input', 'Nothing to change.');
    }
    const organisationId = await resolveOrganisation(ctx, requested);

    const stop = await ctx.api.updateStop(ctx.delegation, organisationId, stopId, changes);

    return {
      updated: { id: stop.id, from: stop.starts_at, to: stop.ends_at, values: stop.values, note: stop.note },
    };
  },
});

export const deleteStop = defineTool({
  name: 'delete_stop',
  title: 'Delete a recorded stop',
  access: 'write',
  description:
    'Removes what was recorded about a stop. The stopped time itself comes from readings and stays, without a reason.',
  input: z.object(stopInput).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Delete ${await describeStop(ctx, organisationId, input.device_id, input.stop_id)}. The stopped time stays, without a reason.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteStop(ctx.delegation, organisationId, input.stop_id);

    return { deleted: input.stop_id };
  },
});

export const tools = [getActivity, comparePerformance, recordStop, updateStop, deleteStop];
