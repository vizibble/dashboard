import { z } from 'zod';

import { round } from '@/mcp/core/math';
import { defineTool, ToolError } from '@/mcp/server/define-tool';
import { boundedList, locationPaths, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';

import { type ToolContext } from '@/mcp/server/define-tool';
import { idInput, listLimitInput, matches, metricKeyInput, nameInput, nameOf } from '@/mcp/server/results';
import { metricDataTypes } from '@/mcp/upstream/schemas';

const listDevicesWithLocations = async (
  ctx: ToolContext,
  organisationId: string,
  filter: {
    locationId?: string;
    includeDescendants?: boolean;
    search?: string;
    status?: string;
    limit?: number;
  },
) => {
  const [list, locations] = await Promise.all([
    ctx.api.devices(ctx.delegation, organisationId, filter),
    ctx.api.locations(ctx.delegation, organisationId),
  ]);

  const paths = locationPaths(locations);

  const selected = list.devices.filter(
    (d) => matches(d.name, filter.search) && (!filter.status || d.status === filter.status),
  );

  const bounded = boundedList(selected, filter.limit ?? 50);

  return {
    organisation_id: organisationId,
    truncated: list.truncated,
    devices: bounded.items.map((d) => ({
      id: d.id,
      name: d.name,
      location: paths.get(d.location_id) ?? null,
      location_id: d.location_id,
      template: d.template_name,
      status: d.status,
      last_seen_at: d.last_seen_at?.toISOString() ?? null,
    })),
    returned: bounded.returned,
    total: bounded.total,
    truncated_by_limit: bounded.truncated,
  };
};

export const listDevices = defineTool({
  name: 'list_devices',
  title: 'List devices',
  description:
    'Lists devices with their location, template and connectivity (online/offline/never, from the last time data arrived). Filter by `search` (name contains), `location_id` (includes sub-locations) or `status`. Use to turn a device or sensor the user names into a device id.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      search: z.string().max(100).optional(),
      location_id: z.uuid().optional(),
      status: z.enum(['online', 'offline', 'never']).optional(),
      limit: listLimitInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return listDevicesWithLocations(ctx, organisationId, {
      locationId: input.location_id,
      search: input.search,
      status: input.status,
      limit: input.limit,
    });
  },
});

export const listDeviceMetrics = defineTool({
  name: 'list_device_metrics',
  title: 'Device metrics',
  description:
    "Lists the metrics (parameters) a device records: key, label, unit and data type. Text and on/off metrics can't be averaged; a `running_total` (meter, counter) is measured with 'increase'; one that `adds_up` (kg, pieces, turns since the last report) with 'sum'. Omit `device_id` to list the organisation's whole metric catalogue instead, to check units or reuse an existing metric.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device').optional(),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    if (!input.device_id) {
      const catalogue = await ctx.api.parameters(ctx.delegation, organisationId);

      return {
        catalogue: catalogue.map((m) => ({
          key: m.key,
          label: m.label,
          unit: m.symbol ?? m.unit,
          kind: m.kind,
          data_type: m.data_type,
          built_in: m.is_built_in,
        })),
      };
    }

    const metrics = await ctx.api.metrics(ctx.delegation, organisationId, {
      device_ids: [input.device_id],
    });

    return {
      device_id: input.device_id,
      metrics: metrics.map((m) => ({
        key: m.key,
        label: m.label,
        unit: m.symbol ?? m.unit,
        data_type: m.data_type,
        running_total: m.is_counter || undefined,
        adds_up: m.adds_up || undefined,
      })),
    };
  },
});

export const createMetric = defineTool({
  name: 'create_metric',
  title: 'Add a metric',
  access: 'write',
  description:
    "Adds a custom metric to the organisation's catalogue (a measurement the built-in list doesn't have), so templates can use it. Check list_device_metrics (without a device) first and reuse an existing metric when one fits. The key is permanent and starts with a letter.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      key: metricKeyInput,
      label: nameInput,
      kind: z
        .enum(['reading', 'context'])
        .default('reading')
        .describe(
          "'reading': sent by the device. 'context': holds until changed, like operator or mould (text or number).",
        ),
      data_type: z.enum(metricDataTypes).default('number'),
      unit: z.string().trim().max(40).optional().describe('e.g. Celsius.'),
      symbol: z.string().trim().max(16).optional().describe('e.g. °C.'),
      is_counter: z
        .boolean()
        .default(false)
        .describe(
          'True for a running total that only goes up, like an energy meter (kWh) or a stroke counter.',
        ),
      adds_up: z
        .boolean()
        .default(false)
        .describe(
          'True when each value is an amount since the last report (turns, pieces), so a period is their sum.',
        ),
      uses_list: z
        .boolean()
        .default(false)
        .describe('Text context only: picked from a list kept on the Shifts and lists page, not typed.'),
    })
    .strict(),
  describe(input) {
    return `Add the metric "${input.label}" (${input.key}${input.symbol ? `, ${input.symbol}` : ''}) to the catalogue. Its key can't be changed afterwards.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const metric = await ctx.api.createParameter(ctx.delegation, organisationId, {
      key: input.key,
      label: input.label,
      kind: input.kind,
      data_type: input.data_type,
      unit: input.unit ?? null,
      symbol: input.symbol ?? null,
      is_counter: input.is_counter,
      adds_up: input.adds_up,
      uses_list: input.uses_list,
    });

    return { created: { key: metric.key, label: metric.label } };
  },
});

export const createUnit = defineTool({
  name: 'create_unit',
  title: 'Add a unit of what is made',
  access: 'write',
  description:
    "Adds a unit the output is counted in: kg, piece, roll, metre, box. One unit is so many of base_key (a count, or another unit: a roll can be counted in kg), and how many is set on each item with save_list_entry, under the returned size_key. Different items can have different numbers, and one item can have several units. Then add the unit's key to the template with set_template_parameters; what it needs is added with it. Its amounts add up (sum). They need a job with the item running. replace turns an existing calculated field of the same name into the unit, so charts of it keep working.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      label: nameInput.describe('e.g. Kg, Piece, Roll.'),
      base_key: metricKeyInput,
      list_key: metricKeyInput.default('item').describe('The job list whose entries hold the number.'),
      replace: z.boolean().default(false),
    })
    .strict(),
  describe(input) {
    return `Add the unit "${input.label}", counted from ${input.base_key}, with its number set on each ${input.list_key}${input.replace ? `. The calculated field "${input.label}" becomes this unit and its old formula goes` : ''}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const catalogue = await ctx.api.parameters(ctx.delegation, organisationId);

    const idOf = (key: string) => {
      const found = catalogue.find((entry) => entry.key === key);

      if (!found) {
        throw new ToolError('invalid_input', `There is no metric or list with key ${key}.`);
      }

      return found.id;
    };

    const unit = await ctx.api.createUnit(ctx.delegation, organisationId, {
      label: input.label,
      base_id: idOf(input.base_key),
      filled_by: idOf(input.list_key),
      replace: input.replace,
    });

    return { created: { key: unit.key, label: unit.label, size_key: `${unit.key}_size` } };
  },
});

export const createDevice = defineTool({
  name: 'create_device',
  title: 'Register device',
  access: 'write',
  description:
    'Registers a new device in a location using a template. Its key for sending data is made on its page in the Vizibble website (New key).',
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: nameInput,
      template_id: idInput('Template'),
      location_id: idInput('Location'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const [template, location] = await Promise.all([
      nameOf('template', ctx, organisationId, input.template_id),
      nameOf('location', ctx, organisationId, input.location_id),
    ]);

    return `Register device "${input.name}" (template "${template}") in "${location}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const device = await ctx.api.createDevice(ctx.delegation, organisationId, {
      name: input.name,
      template_id: input.template_id,
      location_id: input.location_id,
    });

    return {
      created: {
        id: device.id,
        name: device.name,
        template: device.template_name,
      },
      next_step: 'Open the device in Vizibble and choose New key, then enter that key on the device.',
    };
  },
});

export const updateDevice = defineTool({
  name: 'update_device',
  title: 'Update device',
  access: 'write',
  description:
    'Renames a device, moves it to another location, or switches its template. Pass only what changes.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
      name: nameInput.optional(),
      location_id: z.uuid().optional(),
      template_id: z.uuid().optional(),
    })
    .strict()
    .refine((v) => v.name || v.location_id || v.template_id, {
      message: 'Say what to change: name, location_id or template_id.',
    }),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const changes: string[] = [];

    if (input.name) {
      changes.push(`rename it to "${input.name}"`);
    }
    if (input.location_id) {
      changes.push(`move it to "${await nameOf('location', ctx, organisationId, input.location_id)}"`);
    }
    if (input.template_id) {
      changes.push(
        `switch it to template "${await nameOf('template', ctx, organisationId, input.template_id)}"`,
      );
    }

    return `Update device "${await nameOf('device', ctx, organisationId, input.device_id)}": ${changes.join(', ')}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const device = await ctx.api.updateDevice(ctx.delegation, organisationId, input.device_id, {
      name: input.name,
      location_id: input.location_id,
      template_id: input.template_id,
    });

    return {
      updated: {
        id: device.id,
        name: device.name,
        template: device.template_name,
        location_id: device.location_id,
      },
    };
  },
});

const HOUR_MS = 3_600_000;

const hoursSince = (date: Date | null, now: number) =>
  date ? round((now - date.getTime()) / HOUR_MS, 1) : null;

const deviceHealth = defineTool({
  name: 'device_health',
  title: 'Device health',
  description:
    "Which devices are offline, have never sent data, or are online but stale, and for how long. Use for 'what's down', 'which sensors stopped reporting' or a morning check. Hours are measured from the last reading received.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      location_id: z.uuid().optional().describe('Limit to this location and its sub-locations.'),
      stale_after_hours: z
        .number()
        .min(0.1)
        .max(720)
        .default(24)
        .describe('A device that is still marked online but has sent nothing for this long is stale.'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const [list, locations] = await Promise.all([
      ctx.api.devices(ctx.delegation, organisationId, { locationId: input.location_id }),
      ctx.api.locations(ctx.delegation, organisationId),
    ]);

    const paths = locationPaths(locations);

    const now = Date.now();

    const describe = (device: (typeof list.devices)[number]) => ({
      device_id: device.id,
      name: device.name,
      location: paths.get(device.location_id) ?? null,
      last_seen_at: device.last_seen_at?.toISOString() ?? null,
      hours_since_last_data: hoursSince(device.last_seen_at, now),
    });

    const offline = list.devices.filter((d) => d.status === 'offline').map(describe);

    const never = list.devices.filter((d) => d.status === 'never').map(describe);

    const stale = list.devices
      .filter(
        (d) =>
          d.status === 'online' &&
          d.last_seen_at !== null &&
          now - d.last_seen_at.getTime() > input.stale_after_hours * HOUR_MS,
      )
      .map(describe);

    return {
      total_devices: list.devices.length,
      online: list.devices.filter((d) => d.status === 'online').length,
      offline: offline.sort((a, b) => (b.hours_since_last_data ?? 0) - (a.hours_since_last_data ?? 0)),
      never_reported: never,
      stale,
      truncated: list.truncated,
    };
  },
});

export const deleteDevice = defineTool({
  name: 'delete_device',
  title: 'Delete device',
  access: 'write',
  description:
    'Deletes a device for good. Its past readings are kept but no longer shown, its key stops working and a running job on it ends.',
  input: z.object({ organisation_id: organisationIdInput, device_id: idInput('Device') }).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Delete device "${await nameOf('device', ctx, organisationId, input.device_id)}". It stops accepting data, a running job on it ends, and this cannot be undone.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteDevice(ctx.delegation, organisationId, input.device_id);

    return { deleted: input.device_id };
  },
});

export const tools = [
  listDevices,
  listDeviceMetrics,
  createMetric,
  createUnit,
  createDevice,
  updateDevice,
  deleteDevice,
  deviceHealth,
];
