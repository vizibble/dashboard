import { z } from 'zod';

import { urls } from '@/mcp/core/config';
import { round } from '@/mcp/core/math';
import { defineTool } from '@/mcp/mcp/define-tool';
import { locationPaths, organisationIdInput, resolveOrganisation } from '@/mcp/mcp/results';

/** Read-only tools for finding things, checking health and explaining the setup. */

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
      offline_after_seconds: list.offline_after_seconds,
      offline: offline.sort((a, b) => (b.hours_since_last_data ?? 0) - (a.hours_since_last_data ?? 0)),
      never_reported: never,
      stale,
      truncated: list.truncated,
    };
  },
});

const searchable = ['device', 'location', 'template', 'dashboard', 'report', 'alert'] as const;

/** Every word of the query must appear somewhere in the name; closer names rank first. */
function score(name: string, query: string) {
  const text = name.toLowerCase();

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  if (words.length === 0 || !words.every((word) => text.includes(word))) {
    return 0;
  }

  if (text === query.toLowerCase()) {
    return 3;
  }

  return text.startsWith(words[0] ?? '') ? 2 : 1;
}

const findAnything = defineTool({
  name: 'find_anything',
  title: 'Find anything',
  description:
    "Searches names across devices, locations, templates, dashboards, reports and alerts at once and returns ids ready for other tools. Use when the user names something and you don't know what kind of thing it is.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      query: z.string().trim().min(1).max(100),
      kinds: z.array(z.enum(searchable)).min(1).optional(),
      limit: z.number().int().min(1).max(50).default(20),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const wanted = new Set(input.kinds ?? searchable);

    const none = Promise.resolve([] as { id: string; name: string; detail?: string | null }[]);

    const [devices, locations, templates, dashboards, reports, alerts] = await Promise.all([
      wanted.has('device')
        ? ctx.api
            .devices(ctx.delegation, organisationId, {})
            .then((r) => r.devices.map((d) => ({ id: d.id, name: d.name, detail: d.template_name })))
        : none,
      wanted.has('location')
        ? ctx.api.locations(ctx.delegation, organisationId).then((r) => {
            const paths = locationPaths(r);

            return r.map((l) => ({ id: l.id, name: l.name, detail: paths.get(l.id) }));
          })
        : none,
      wanted.has('template')
        ? ctx.api
            .templates(ctx.delegation, organisationId)
            .then((r) => r.map((t) => ({ id: t.id, name: t.name, detail: t.description })))
        : none,
      wanted.has('dashboard')
        ? ctx.api
            .dashboards(ctx.delegation, organisationId)
            .then((r) => r.map((d) => ({ id: d.id, name: d.name, detail: d.description })))
        : none,
      wanted.has('report')
        ? ctx.api
            .reports(ctx.delegation, organisationId)
            .then((r) => r.map((x) => ({ id: x.id, name: x.name, detail: x.subject })))
        : none,
      wanted.has('alert')
        ? ctx.api
            .alerts(ctx.delegation, organisationId)
            .then((r) => r.map((a) => ({ id: a.id, name: a.name, detail: a.metric_key })))
        : none,
    ]);

    const tag = <T extends { name: string }>(kind: string, rows: T[]) =>
      rows.map((row) => ({ kind, ...row, score: score(row.name, input.query) }));

    const results = [
      ...tag('device', devices),
      ...tag('location', locations),
      ...tag('template', templates),
      ...tag('dashboard', dashboards),
      ...tag('report', reports),
      ...tag('alert', alerts),
    ]
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .slice(0, input.limit)
      .map(({ score: _score, ...row }) => row);

    return {
      query: input.query,
      results,
      note: results.length === 0 ? 'Nothing matched. Try fewer or different words.' : undefined,
    };
  },
});

const pages = {
  dashboards: '/dashboard',
  devices: '/devices',
  locations: '/locations',
  templates: '/templates',
  alerts: '/alerts',
  new_alert: '/alerts/new',
  reports: '/reports',
  new_report: '/reports/new',
  members: '/members',
  settings: '/settings',
  integrations: '/integrations',
} as const;

const detailPages = {
  device: '/devices',
  location: '/locations',
  template: '/templates',
  alert: '/alerts',
  report: '/reports',
} as const;

const dashboardLink = defineTool({
  name: 'dashboard_link',
  title: 'Link to Vizibble',
  description:
    "Returns a link into the Vizibble website, for things Vera can't do itself: inviting members, billing-style settings, building a complex alert or report visually. Give `page` for a section, or `kind` + `id` for one item.",
  input: z
    .object({
      page: z.enum(Object.keys(pages) as [keyof typeof pages, ...(keyof typeof pages)[]]).optional(),
      kind: z
        .enum(Object.keys(detailPages) as [keyof typeof detailPages, ...(keyof typeof detailPages)[]])
        .optional(),
      id: z.uuid().optional(),
    })
    .strict(),
  run(input) {
    const web = urls().issuer.replace(/\/api\/v2\/auth$/, '');

    const path =
      input.kind && input.id ? `${detailPages[input.kind]}/${input.id}` : pages[input.page ?? 'dashboards'];

    return Promise.resolve({
      url: `${web}${path}`,
      note: 'The user must be signed in to Vizibble to open it.',
    });
  },
});

export const tools = [deviceHealth, findAnything, dashboardLink];
