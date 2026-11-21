import { z } from 'zod';

import { defineTool } from '@/mcp/mcp/define-tool';
import { organisationIdInput, resolveOrganisation } from '@/mcp/mcp/results';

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

export const tools = [listOrganizations, getSettings];
