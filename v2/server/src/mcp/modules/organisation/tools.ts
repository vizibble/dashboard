import { z } from 'zod';

import { urls } from '@/mcp/core/config';
import { defineTool, ToolError } from '@/mcp/server/define-tool';
import { boundedList, locationPaths, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';
import { clockTimeSchema, shiftsSchema, timezoneSchema } from '@/mcp/upstream/schemas';

export const listOrganizations = defineTool({
  name: 'list_organizations',
  title: 'List organisations',
  description:
    'Lists the Vizibble organisations the user belongs to, with their role and timezone. Use first when the user has several organisations or asks which ones they can see.',
  input: z.object({}).strict(),
  async run(_input, ctx) {
    const me = await ctx.api.me(ctx.delegation);

    return {
      user: { name: me.user.name },
      current_organisation_id: ctx.activeOrganisationId ?? me.default_organisation_id,
      organisations: me.organisations.map((o) => ({
        id: o.id,
        name: o.name,
        role: o.role,
        timezone: o.timezone,
      })),
    };
  },
});

export const getSettings = defineTool({
  name: 'get_organisation_settings',
  title: 'Organisation settings',
  description:
    "Returns the organisation's timezone, production day start and working shifts. These define 'today', 'yesterday', 'this week' and the current/previous shift. Change them with update_organisation_settings; `can_edit` says whether this user may.",
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const settings = await ctx.api.settings(ctx.delegation, organisationId);

    return {
      timezone: settings.timezone,
      day_start: settings.day_start ?? '00:00',
      shifts: settings.shifts ?? [],
      can_edit: settings.can_edit,
    };
  },
});

export const updateSettings = defineTool({
  name: 'update_organisation_settings',
  title: 'Change shifts, day start or time zone',
  access: 'write',
  description:
    "Changes the organisation's time zone, the time its day starts, or its working shifts. `shifts` replaces the whole list, so send every shift that should remain (get_organisation_settings has them). Affects every dashboard, report and shift total.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      timezone: timezoneSchema.optional().describe("e.g. 'Asia/Kolkata'."),
      day_start: clockTimeSchema.optional().describe('24-hour HH:MM.'),
      shifts: shiftsSchema
        .optional()
        .describe('Start and end are 24-hour HH:MM. An end before the start is the next day.'),
    })
    .strict(),
  describe(input) {
    const shifts = input.shifts?.map((shift) => `${shift.name} ${shift.start}–${shift.end}`);

    const changes = [
      input.timezone && `time zone to ${input.timezone}`,
      input.day_start && `day start to ${input.day_start}`,
      shifts && (shifts.length > 0 ? `all shifts to: ${shifts.join(', ')}` : 'shifts to none'),
    ].filter(Boolean);

    return `Change ${changes.join('; ')} for the whole organisation.`;
  },
  async run(input, ctx) {
    const { organisation_id: requested, ...changes } = input;

    if (Object.values(changes).every((value) => value === undefined)) {
      throw new ToolError('invalid_input', 'Nothing to change.');
    }
    const organisationId = await resolveOrganisation(ctx, requested);

    const saved = await ctx.api.updateSettings(ctx.delegation, organisationId, changes);

    return { updated: { timezone: saved.timezone, day_start: saved.day_start, shifts: saved.shifts } };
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

    const matches = [
      ...tag('device', devices),
      ...tag('location', locations),
      ...tag('template', templates),
      ...tag('dashboard', dashboards),
      ...tag('report', reports),
      ...tag('alert', alerts),
    ]
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

    const bounded = boundedList(matches, input.limit);

    const results = bounded.items.map(({ score: _score, ...row }) => row);

    return {
      query: input.query,
      results,
      returned: bounded.returned,
      total: bounded.total,
      truncated: bounded.truncated,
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
  job_cards: '/job-cards',
  members: '/settings/organisation',
  settings: '/settings/organisation',
  shifts: '/shifts-and-lists',
  timezone: '/shifts-and-lists',
  stop_reasons: '/shifts-and-lists',
  context_keys: '/templates',
  integrations: '/settings/account',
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
    "Link to a Vizibble website page (`page`) or one item (`kind` + `id`), for anything that can't be done here: members and logo (page 'settings'), device keys, sharing, recipients.",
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

export const tools = [listOrganizations, getSettings, updateSettings, findAnything, dashboardLink];
