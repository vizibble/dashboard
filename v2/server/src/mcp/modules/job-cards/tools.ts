import { z } from 'zod';

import { defineTool, type ToolContext } from '@/mcp/server/define-tool';
import { boundedList, idInput, nameOf, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';
import type { JobCard } from '@/mcp/upstream/schemas';

/** A card without the form details and history the website needs. */
const brief = (card: JobCard) => ({
  id: card.id,
  device_id: card.device_id,
  device_name: card.device_name,
  started_at: card.started_at.toISOString(),
  ended_at: card.ended_at?.toISOString() ?? null,
  paused: card.paused || undefined,
  remaining: card.remaining ?? undefined,
  values: Object.fromEntries(card.values.flatMap((v) => (v.value === null ? [] : [[v.key, v.value]]))),
  rejects: card.rejects.map((r) => ({
    reject_id: r.id,
    at: r.at.toISOString(),
    quantity: r.quantity,
    values: Object.fromEntries(r.values.map((v) => [v.key, v.value])),
    operator: r.operator ?? undefined,
  })),
});

const cardOf = async (ctx: ToolContext, organisationId: string, id: string) =>
  (await ctx.api.jobCards(ctx.delegation, organisationId)).find((card) => card.id === id);

/** Names a job by its device and start, so nobody approves an id. */
async function describeJob(ctx: ToolContext, organisationId: string, id: string) {
  const card = await cardOf(ctx, organisationId, id);

  return card ? `the job on "${card.device_name}" started ${card.started_at.toISOString()}` : 'a job card';
}

const valueInput = z
  .object({
    key: z.string().trim().min(1).max(100),
    value: z.union([z.string(), z.number(), z.null()]),
  })
  .strict();

export const listJobCards = defineTool({
  name: 'list_job_cards',
  title: 'List job cards',
  description:
    'Lists running and ended jobs, newest first, with their filled-in values and rejects. Optionally for one device or only the running ones.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device').optional(),
      running_only: z.boolean().default(false),
      limit: z.number().int().min(1).max(100).default(20),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const cards = await ctx.api.jobCards(ctx.delegation, organisationId, input.device_id);

    const { items, total, truncated } = boundedList(
      cards.filter((card) => !input.running_only || card.ended_at === null),
      input.limit,
    );

    return { job_cards: items.map(brief), total, truncated };
  },
});

export const listPickLists = defineTool({
  name: 'list_pick_lists',
  title: 'Pick lists',
  description:
    "The names to choose from for every key that uses a list and that a template asks for (operator, item, stop_reason, reject_reason…), with what each entry sets on other keys (an item's ideal_rate and counts_per_unit…). A value that isn't on its list is refused; add new ones with save_list_entry.",
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const lists = await ctx.api.pickLists(ctx.delegation, organisationId);

    return {
      lists: lists
        .filter((list) => list.in_use)
        .map(({ key, label, options }) => ({
          key,
          label,
          options: options.map(({ id, name, values }) => ({
            entry_id: id,
            name,
            sets:
              values.length === 0
                ? undefined
                : Object.fromEntries(values.map(({ key, value }) => [key, value])),
          })),
        })),
    };
  },
});

export const createJobCard = defineTool({
  name: 'create_job_card',
  title: 'Create job card',
  access: 'write',
  description:
    "Starts a job card on a device. Values are optional except the keys get_context marks required. Take operator and item names from list_pick_lists; a list entry fills in the keys it sets. Don't copy values from an earlier job unless asked.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
      started_at: z.iso.datetime({ offset: true }).optional(),
      values: z.array(valueInput).max(50).default([]),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const device = await nameOf('device', ctx, organisationId, input.device_id);

    return `Create a job card on "${device}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await ctx.api.createJobCard(ctx.delegation, organisationId, input);

    return { created: brief(card) };
  },
});

export const updateJobCard = defineTool({
  name: 'update_job_card',
  title: 'Edit or end job card',
  access: 'write',
  description:
    "Corrects the values a job card started with, or ends/reopens it with ended_at. Ending clears the job's details from the device (ideal rate and counts per unit stay). Add rejected pieces with add_job_rejects, not the rejected value. For a change of operator or target during a job use set_context; a new item means ending the job and creating the next one at the same time.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_card_id: idInput('Job card'),
      ended_at: z.iso.datetime({ offset: true }).nullable().optional(),
      values: z.array(valueInput).max(50).optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const changes = [
      ...(input.values ?? []).map(({ key, value }) => `${key} → ${value ?? 'empty'}`),
      input.ended_at && `end it at ${input.ended_at}`,
      input.ended_at === null && 'open it again',
    ].filter(Boolean);

    return `Change ${await describeJob(ctx, organisationId, input.job_card_id)}: ${changes.join(', ')}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await ctx.api.updateJobCard(ctx.delegation, organisationId, input.job_card_id, {
      ended_at: input.ended_at,
      values: input.values,
    });

    return { updated: brief(card) };
  },
});

export const addJobRejects = defineTool({
  name: 'add_job_rejects',
  title: 'Add rejected pieces',
  access: 'write',
  description:
    "Records pieces rejected on a job ('5 rejected on Loom 3, weaving fault'). Adds to what is already recorded. `values` are keys from `reject` in get_context (reject_reason, and any other the device asks for), with names from list_pick_lists. Give operator only when the job had several operators and the user says who made them.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_card_id: idInput('Job card'),
      quantity: z.number().positive(),
      values: z.array(valueInput).max(20).default([]),
      operator: z.string().trim().max(120).optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const why = input.values.map(({ value }) => value).filter((value) => value !== null);

    return `Add ${input.quantity} rejected${why.length > 0 ? ` (${why.join(', ')})` : ''} to ${await describeJob(ctx, organisationId, input.job_card_id)}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await ctx.api.addJobRejects(ctx.delegation, organisationId, input.job_card_id, {
      quantity: input.quantity,
      values: input.values,
      operator: input.operator,
    });

    return { rejects: brief(card).rejects };
  },
});

export const deleteJobCard = defineTool({
  name: 'delete_job_card',
  title: 'Delete job card',
  access: 'write',
  description: 'Deletes a job card and the context values it set.',
  input: z.object({ organisation_id: organisationIdInput, job_card_id: idInput('Job card') }).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Delete ${await describeJob(ctx, organisationId, input.job_card_id)}, with the values and rejects recorded on it.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteJobCard(ctx.delegation, organisationId, input.job_card_id);

    return { deleted: true };
  },
});

export const deleteJobReject = defineTool({
  name: 'delete_job_reject',
  title: 'Remove a reject entry',
  access: 'write',
  description: 'Removes one entry of rejected pieces from a job. Entry ids are in list_job_cards.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_card_id: idInput('Job card'),
      reject_id: idInput('Reject entry'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await cardOf(ctx, organisationId, input.job_card_id);

    const entry = card?.rejects.find((r) => r.id === input.reject_id);

    return `Remove ${entry ? `the entry of ${entry.quantity} rejected` : 'a reject entry'} from ${await describeJob(ctx, organisationId, input.job_card_id)}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await ctx.api.deleteJobReject(
      ctx.delegation,
      organisationId,
      input.job_card_id,
      input.reject_id,
    );

    return { deleted: input.reject_id, rejects: brief(card).rejects };
  },
});

export const tools = [
  listJobCards,
  listPickLists,
  createJobCard,
  updateJobCard,
  addJobRejects,
  deleteJobReject,
  deleteJobCard,
];
