import { z } from 'zod';

import { defineTool } from '@/mcp/server/define-tool';
import {
  boundedList,
  listLimitInput,
  locationPaths,
  matches,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
} from '@/mcp/server/results';

export const listLocations = defineTool({
  name: 'list_locations',
  title: 'List locations',
  description:
    'Lists sites, areas and production lines (a hierarchy) with their full path. Filter by `search` (name contains) or `parent_id` (direct children). Use to turn a place the user names into a location id.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      search: z.string().max(100).optional().describe('Case-insensitive part of the location name.'),
      parent_id: z.uuid().optional().describe('Only direct children of this location.'),
      limit: listLimitInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const locations = await ctx.api.locations(ctx.delegation, organisationId);

    const paths = locationPaths(locations);

    const selected = locations
      .filter((l) => (input.parent_id ? l.parent_id === input.parent_id : true))
      .filter((l) => matches(paths.get(l.id) ?? l.name, input.search));

    const bounded = boundedList(selected, input.limit);

    return {
      organisation_id: organisationId,
      locations: bounded.items.map((l) => ({
        id: l.id,
        name: l.name,
        path: paths.get(l.id),
        parent_id: l.parent_id,
        holds_devices: !l.can_have_children,
      })),
      returned: bounded.returned,
      total: bounded.total,
      truncated: bounded.truncated,
    };
  },
});

export const createLocation = defineTool({
  name: 'create_location',
  title: 'Create location',
  access: 'write',
  description:
    'Creates a site, area or line. Set can_contain_locations=true for a site/area that will hold other locations; leave it false for a place machines are installed (machines can only be placed in those).',
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: nameInput,
      parent_id: z.uuid().optional().describe('Parent location; omit for a top-level site.'),
      can_contain_locations: z.boolean().default(false),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const parent = input.parent_id
      ? ` inside "${await nameOf('location', ctx, organisationId, input.parent_id)}"`
      : ' at the top level';

    return `Create location "${input.name}"${parent}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const location = await ctx.api.createLocation(ctx.delegation, organisationId, {
      name: input.name,
      parent_id: input.parent_id ?? null,
      can_have_children: input.can_contain_locations,
    });

    return { created: { id: location.id, name: location.name } };
  },
});

export const tools = [listLocations, createLocation];
