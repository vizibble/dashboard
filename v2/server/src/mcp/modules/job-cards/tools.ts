import { z } from 'zod';

import { defineTool } from '@/mcp/server/define-tool';
import { idInput, nameOf, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';

const valueInput = z
  .object({
    key: z.string().trim().min(1).max(100),
    value: z.union([z.string(), z.number(), z.null()]),
  })
  .strict();

export const listJobCards = defineTool({
  name: 'list_job_cards',
  title: 'List job cards',
  description: 'Lists running and ended jobs, newest first, optionally for one device.',
  input: z.object({ organisation_id: organisationIdInput, device_id: idInput('Device').optional() }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return { job_cards: await ctx.api.jobCards(ctx.delegation, organisationId, input.device_id) };
  },
});

export const listPickLists = defineTool({
  name: 'list_pick_lists',
  title: 'Pick lists',
  description:
    "The names to choose from for every key that uses a list (operator, item, stop_reason, reject_reason…), with what each entry sets on other keys (an item's ideal_rate and counts_per_unit…). A value that isn't on its list is refused; new ones are added on the Shifts and lists page.",
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const lists = await ctx.api.pickLists(ctx.delegation, organisationId);

    return {
      lists: lists.map(({ key, label, options }) => ({
        key,
        label,
        options: options.map(({ name, values }) => ({
          name,
          sets: Object.fromEntries(values.map(({ key, value }) => [key, value])),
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

    return { created: card };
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
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await ctx.api.updateJobCard(ctx.delegation, organisationId, input.job_card_id, {
      ended_at: input.ended_at,
      values: input.values,
    });

    return { updated: card };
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
  describe(input) {
    return `Add ${input.quantity} rejected to job card "${input.job_card_id}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const card = await ctx.api.addJobRejects(ctx.delegation, organisationId, input.job_card_id, {
      quantity: input.quantity,
      values: input.values,
      operator: input.operator,
    });

    return { rejects: card.rejects };
  },
});

export const deleteJobCard = defineTool({
  name: 'delete_job_card',
  title: 'Delete job card',
  access: 'write',
  description: 'Deletes a job card and the context values it set.',
  input: z.object({ organisation_id: organisationIdInput, job_card_id: idInput('Job card') }).strict(),
  describe(input) {
    return `Delete job card "${input.job_card_id}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteJobCard(ctx.delegation, organisationId, input.job_card_id);

    return { deleted: true };
  },
});

export const tools = [
  listJobCards,
  listPickLists,
  createJobCard,
  updateJobCard,
  addJobRejects,
  deleteJobCard,
];
