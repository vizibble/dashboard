import { z } from 'zod';

import { defineTool, ToolError, type ToolContext } from '@/mcp/server/define-tool';
import { idInput, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';

/** Changing the names people pick from. Reading them is list_pick_lists, in the job cards group. */

const listKeyInput = z.string().trim().min(1).max(100).describe('Key from list_pick_lists.');

async function listOf(ctx: ToolContext, organisationId: string, key: string) {
  const lists = await ctx.api.pickLists(ctx.delegation, organisationId);

  const list = lists.find((l) => l.key === key);

  if (!list) {
    throw new ToolError('not_found', `There is no list "${key}".`, { lists: lists.map((l) => l.key) });
  }

  return list;
}

export const saveListEntry = defineTool({
  name: 'save_list_entry',
  title: 'Add or edit a list entry',
  access: 'write',
  description:
    "Adds a name to a pick list (operator, item, stop reason or any other), or with entry_id renames it (past records too) or changes what it sets. `sets` are values choosing it fills in on other keys (an item's ideal_rate); leave it out to keep them.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      list_key: listKeyInput,
      entry_id: idInput('Entry').optional(),
      name: z.string().trim().min(1).max(160),
      sets: z
        .record(z.string().max(100), z.union([z.string().trim().min(1).max(160), z.number()]))
        .optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const list = await listOf(ctx, organisationId, input.list_key);

    const current = list.options.find((o) => o.id === input.entry_id);

    const sets = Object.entries(input.sets ?? {}).map(([key, value]) => `${key} ${value}`);

    const renamed = input.entry_id && current?.name !== input.name;

    let what = `Add "${input.name}" to`;

    if (input.entry_id) {
      what = renamed
        ? `Rename "${current?.name ?? 'an entry'}" to "${input.name}" in`
        : `Change "${input.name}" in`;
    }

    return `${what} the ${list.label} list${sets.length > 0 ? `, setting ${sets.join(', ')}` : ''}.${renamed ? ' Past records show the new name too.' : ''}`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const list = await listOf(ctx, organisationId, input.list_key);

    const current = list.options.find((o) => o.id === input.entry_id);

    if (input.entry_id && !current) {
      throw new ToolError('not_found', `That entry isn't in the ${list.label} list.`);
    }
    const body = {
      name: input.name,
      values: input.sets
        ? Object.entries(input.sets).map(([key, value]) => ({ key, value }))
        : (current?.values ?? []),
    };

    const saved = current
      ? await ctx.api.updateListEntry(ctx.delegation, organisationId, current.id, body)
      : await ctx.api.createListEntry(ctx.delegation, organisationId, {
          ...body,
          parameter_id: list.parameter_id,
        });

    return { saved: { id: saved.id, name: saved.name, list: list.key } };
  },
});

export const deleteListEntry = defineTool({
  name: 'delete_list_entry',
  title: 'Delete a list entry',
  access: 'write',
  description: 'Removes a name from a pick list. It can no longer be chosen; past records keep it.',
  input: z
    .object({ organisation_id: organisationIdInput, list_key: listKeyInput, entry_id: idInput('Entry') })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const list = await listOf(ctx, organisationId, input.list_key);

    const entry = list.options.find((o) => o.id === input.entry_id);

    return `Delete "${entry?.name ?? 'an unknown entry'}" from the ${list.label} list. It can no longer be chosen; past records keep it.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteListEntry(ctx.delegation, organisationId, input.entry_id);

    return { deleted: input.entry_id };
  },
});

export const tools = [saveListEntry, deleteListEntry];
