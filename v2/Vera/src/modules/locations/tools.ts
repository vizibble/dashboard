import { z } from 'zod';

import { defineTool } from '@/mcp/define-tool';
import {
  idInput,
  locationPaths,
  matches,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
} from '@/mcp/results';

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
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const locations = await ctx.api.locations(ctx.delegation, organisationId);
    const paths = locationPaths(locations);
    const selected = locations
      .filter((l) => (input.parent_id ? l.parent_id === input.parent_id : true))
      .filter((l) => matches(paths.get(l.id) ?? l.name, input.search))
      .slice(0, 200);
    return {
      organisation_id: organisationId,
      locations: selected.map((l) => ({
        id: l.id,
        name: l.name,
        path: paths.get(l.id),
        parent_id: l.parent_id,
        holds_devices: !l.can_have_children,
      })),
    };
  },
});

export const getLocationDetails = defineTool({
  name: 'get_location_details',
  title: 'Location details',
  description:
    "Returns a location's path, its child locations and how many devices it contains (including descendants).",
  input: z
    .object({
      organisation_id: organisationIdInput,
      location_id: idInput('Location'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const [location, locations, devices] = await Promise.all([
      ctx.api.location(ctx.delegation, organisationId, input.location_id),
      ctx.api.locations(ctx.delegation, organisationId),
      ctx.api.devices(ctx.delegation, organisationId, {
        locationId: input.location_id,
        includeDescendants: true,
      }),
    ]);
    const paths = locationPaths(locations);
    return {
      id: location.id,
      name: location.name,
      path: paths.get(location.id),
      children: locations.filter((l) => l.parent_id === location.id).map((l) => ({ id: l.id, name: l.name })),
      device_count: devices.devices.length,
      devices_online: devices.devices.filter((d) => d.status === 'online').length,
    };
  },
});

export const createLocation = defineTool({
  name: 'create_location',
  title: 'Create location',
  access: 'write',
  description:
    'Creates a site, area or line. Set can_contain_locations=true for a site/area that will hold other locations; leave it false for a place devices are installed (devices can only be placed in those).',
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

export const renameLocation = defineTool({
  name: 'rename_location',
  title: 'Rename location',
  access: 'write',
  description: 'Renames a location.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      location_id: idInput('Location'),
      name: nameInput,
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Rename location "${await nameOf('location', ctx, organisationId, input.location_id)}" to "${input.name}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const location = await ctx.api.renameLocation(
      ctx.delegation,
      organisationId,
      input.location_id,
      input.name,
    );
    return { updated: { id: location.id, name: location.name } };
  },
});

export const deleteLocation = defineTool({
  name: 'delete_location',
  title: 'Delete location',
  access: 'write',
  description:
    "Deletes an empty location. Locations that still contain locations or devices can't be deleted.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      location_id: idInput('Location'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Delete location "${await nameOf('location', ctx, organisationId, input.location_id)}". This can't be undone.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    await ctx.api.deleteLocation(ctx.delegation, organisationId, input.location_id);
    return { deleted: input.location_id };
  },
});

export const tools = [listLocations, getLocationDetails, createLocation, renameLocation, deleteLocation];
