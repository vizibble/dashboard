import { z } from 'zod';

import { defineTool } from '@/mcp/define-tool';
import { organisationIdInput, resolveOrganisation } from '@/mcp/results';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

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

export const getOrganizationDetails = defineTool({
  name: 'get_organization_details',
  title: 'Organisation details',
  description: "Returns an organisation's name, timezone and the user's role and permissions in it.",
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return await ctx.api.organisation(ctx.delegation, organisationId);
  },
});

export const getSettings = defineTool({
  name: 'get_organisation_settings',
  title: 'Organisation settings',
  description:
    "Returns the organisation's timezone, production day start and working shifts. These define 'today', 'yesterday', 'this week' and the current/previous shift.",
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
  title: 'Update organisation settings',
  access: 'write',
  description:
    "Changes organisation-wide settings: timezone (IANA name such as Asia/Kolkata), the time the production day starts (HH:MM) and the working shifts used by 'current shift' and 'previous shift'. Send only what changes. Sending shifts REPLACES the whole list, so call get_organisation_settings first and include every shift to keep; shift names must be unique and must not overlap. Affects 'today', 'yesterday' and daily buckets for everyone.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      timezone: z.string().trim().min(1).max(64).optional(),
      day_start: clock.optional(),
      shifts: z
        .array(
          z
            .object({
              name: z.string().trim().min(1).max(40),
              start: clock,
              end: clock,
            })
            .strict(),
        )
        .max(12)
        .optional(),
    })
    .strict()
    .refine((v) => v.timezone || v.day_start || v.shifts, {
      message: 'Say what to change.',
    }),
  async describe(input) {
    const parts = [
      input.timezone && `set the timezone to ${input.timezone}`,
      input.day_start && `start the production day at ${input.day_start}`,
      input.shifts &&
        (input.shifts.length
          ? `set the shifts to ${input.shifts.map((x) => `${x.name} ${x.start}-${x.end}`).join(', ')}`
          : 'remove all shifts'),
    ].filter(Boolean);
    return `For every member of the organisation: ${parts.join(', ')}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const { organisation_id: _org, ...changes } = input;
    const settings = await ctx.api.updateSettings(ctx.delegation, organisationId, changes);
    return {
      updated: {
        timezone: settings.timezone,
        day_start: settings.day_start ?? '00:00',
        shifts: settings.shifts ?? [],
      },
    };
  },
});

export const tools = [listOrganizations, getOrganizationDetails, getSettings, updateSettings];
