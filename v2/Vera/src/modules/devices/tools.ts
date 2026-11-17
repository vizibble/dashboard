import { z } from 'zod';

import { defineTool, type ToolContext } from '@/mcp/define-tool';
import {
  idInput,
  locationPaths,
  matches,
  metricKeyInput,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
} from '@/mcp/results';
import { metricDataTypes } from '@/upstream/schemas';

const listDevicesWithLocations = async (
  ctx: ToolContext,
  organisationId: string,
  filter: {
    locationId?: string;
    includeDescendants?: boolean;
    search?: string;
    status?: string;
  },
) => {
  const [list, locations] = await Promise.all([
    ctx.api.devices(ctx.delegation, organisationId, filter),
    ctx.api.locations(ctx.delegation, organisationId),
  ]);
  const paths = locationPaths(locations);
  return {
    organisation_id: organisationId,
    offline_after_seconds: list.offline_after_seconds,
    truncated: list.truncated,
    devices: list.devices
      .filter((d) => matches(d.name, filter.search) && (!filter.status || d.status === filter.status))
      .map((d) => ({
        id: d.id,
        name: d.name,
        location: paths.get(d.location_id) ?? null,
        location_id: d.location_id,
        template: d.template_name,
        status: d.status,
        last_seen_at: d.last_seen_at?.toISOString() ?? null,
      })),
  };
};

export const listDevices = defineTool({
  name: 'list_devices',
  title: 'List devices',
  description:
    'Lists devices with their location, template and connectivity (online/offline/never, from the last time data arrived). Filter by `search` (name contains), `location_id` (includes sub-locations) or `status`. Use to turn a machine or sensor the user names into a device id.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      search: z.string().max(100).optional(),
      location_id: z.uuid().optional(),
      status: z.enum(['online', 'offline', 'never']).optional(),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return listDevicesWithLocations(ctx, organisationId, {
      locationId: input.location_id,
      search: input.search,
      status: input.status,
    });
  },
});

export const listLocationDevices = defineTool({
  name: 'list_location_devices',
  title: 'Devices in a location',
  description: 'Lists the devices in a location, by default including every sub-location.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      location_id: idInput('Location'),
      include_descendants: z.boolean().default(true),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return listDevicesWithLocations(ctx, organisationId, {
      locationId: input.location_id,
      includeDescendants: input.include_descendants,
    });
  },
});

export const listDeviceMetrics = defineTool({
  name: 'list_device_metrics',
  title: 'Device metrics',
  description:
    "Lists the metrics (parameters) a device records: key, label, unit and data type. Text and on/off metrics can't be averaged.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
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
      })),
    };
  },
});

export const getDeviceDetails = defineTool({
  name: 'get_device_details',
  title: 'Device details',
  description: "Returns a device's location, template, connectivity and the metrics it records.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const [device, list, locations, metrics] = await Promise.all([
      ctx.api.device(ctx.delegation, organisationId, input.device_id),
      ctx.api.devices(ctx.delegation, organisationId),
      ctx.api.locations(ctx.delegation, organisationId),
      ctx.api.metrics(ctx.delegation, organisationId, {
        device_ids: [input.device_id],
      }),
    ]);
    const status = list.devices.find((d) => d.id === device.id);
    return {
      id: device.id,
      name: device.name,
      template: device.template_name,
      location: locationPaths(locations).get(device.location_id) ?? null,
      status: status?.status ?? null,
      last_seen_at: status?.last_seen_at?.toISOString() ?? null,
      metrics: metrics.map((m) => ({
        key: m.key,
        label: m.label,
        unit: m.symbol ?? m.unit,
        data_type: m.data_type,
      })),
    };
  },
});

export const listMetricCatalogue = defineTool({
  name: 'list_metric_catalogue',
  title: 'Metric catalogue',
  description:
    'Lists the standard and organisation-specific metric definitions to reuse when building templates (keys, units, data types).',
  input: z
    .object({
      organisation_id: organisationIdInput,
      search: z.string().max(100).optional(),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const all = await ctx.api.metricDefinitions(ctx.delegation, organisationId);
    const term = input.search?.toLowerCase();
    const metrics = term ? all.filter((m) => `${m.key} ${m.label}`.toLowerCase().includes(term)) : all;
    return { metrics: metrics.slice(0, 100) };
  },
});

export const createMetric = defineTool({
  name: 'create_metric',
  title: 'Add a metric',
  access: 'write',
  description:
    "Adds a custom metric to the organisation's catalogue (a measurement the built-in list doesn't have), so templates can use it. Check list_metric_catalogue first and reuse an existing metric when one fits. The key is permanent and starts with a letter.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      key: metricKeyInput,
      label: nameInput,
      data_type: z.enum(metricDataTypes).default('number'),
      unit: z.string().trim().max(40).optional().describe('e.g. Celsius.'),
      symbol: z.string().trim().max(16).optional().describe('e.g. °C.'),
    })
    .strict(),
  async describe(input) {
    return `Add the metric "${input.label}" (${input.key}${input.symbol ? `, ${input.symbol}` : ''}) to the catalogue. Its key can't be changed afterwards.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const metric = await ctx.api.createMetricDefinition(ctx.delegation, organisationId, {
      key: input.key,
      label: input.label,
      data_type: input.data_type,
      unit: input.unit ?? null,
      symbol: input.symbol ?? null,
    });
    return { created: { key: metric.key, label: metric.label } };
  },
});

export const createDevice = defineTool({
  name: 'create_device',
  title: 'Register device',
  access: 'write',
  description:
    "Registers a new device in a location using a template. The device's secret key is never shown here: the user copies it from the device page in Vizibble (Rotate key).",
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
      next_step: 'Open the device in Vizibble and use Rotate key to get its connection key.',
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
    if (input.name) changes.push(`rename it to "${input.name}"`);
    if (input.location_id)
      changes.push(`move it to "${await nameOf('location', ctx, organisationId, input.location_id)}"`);
    if (input.template_id)
      changes.push(
        `switch it to template "${await nameOf('template', ctx, organisationId, input.template_id)}"`,
      );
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

export const deleteDevice = defineTool({
  name: 'delete_device',
  title: 'Delete device',
  access: 'write',
  description: 'Deletes a device. Its key stops working immediately; its recorded telemetry is kept.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Delete device "${await nameOf('device', ctx, organisationId, input.device_id)}". It will stop sending data.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    await ctx.api.deleteDevice(ctx.delegation, organisationId, input.device_id);
    return { deleted: input.device_id };
  },
});

export const tools = [
  listDevices,
  listLocationDevices,
  listDeviceMetrics,
  getDeviceDetails,
  listMetricCatalogue,
  createMetric,
  createDevice,
  updateDevice,
  deleteDevice,
];
