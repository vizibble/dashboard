import { z } from 'zod';

import { defineTool, ToolError, type ToolContext } from '@/mcp/server/define-tool';
import { boundedList, idInput, nameOf, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';
import type { Job } from '@/mcp/upstream/schemas';

const valuesOf = (values: Job['values']) =>
  Object.fromEntries(values.flatMap((v) => (v.value === null ? [] : [[v.key, v.value]])));

/** A job without the form details and history the website needs. */
const brief = (job: Job) => ({
  id: job.id,
  status: job.status,
  device_id: job.device_id,
  device_name: job.device_name,
  planned_start: job.planned_start?.toISOString(),
  planned_end: job.planned_end?.toISOString(),
  values: valuesOf(job.values),
  runs: job.runs.map((run) => ({
    device_name: run.device_name,
    started_at: run.started_at.toISOString(),
    ended_at: run.ended_at?.toISOString() ?? null,
  })),
  rejects: job.runs.flatMap((run) =>
    run.rejects.map((r) => ({
      reject_id: r.id,
      at: r.at.toISOString(),
      quantity: r.quantity,
      values: Object.fromEntries(r.values.map((v) => [v.key, v.value])),
      operator: r.operator ?? undefined,
    })),
  ),
});

const jobOf = (ctx: ToolContext, organisationId: string, id: string) =>
  ctx.api.job(ctx.delegation, organisationId, id);

/** Names a job by its device and start, so nobody approves an id. */
async function describeJob(ctx: ToolContext, organisationId: string, id: string) {
  const job = await jobOf(ctx, organisationId, id);

  const start = job.runs[0]?.started_at ?? job.planned_start;

  return `the job on "${job.device_name}" ${job.status === 'planned' ? 'planned for' : 'started'} ${start?.toISOString()}`;
}

const valueInput = z
  .object({
    key: z.string().trim().min(1).max(100),
    value: z.union([z.string(), z.number(), z.null()]),
  })
  .strict();

const timeInput = z.iso.datetime({ offset: true });

/** The API takes UTC only. */
const utc = (time: string | undefined) => (time === undefined ? undefined : new Date(time).toISOString());

export const listJobs = defineTool({
  name: 'list_jobs',
  title: 'List jobs',
  description:
    'Lists jobs with their details, runs and rejects: every running, paused and planned job and the last finished one of each device. Give from and to for the jobs made or planned in a period. Optionally for one device or one status.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device').optional(),
      status: z.enum(['planned', 'running', 'paused', 'done']).optional(),
      from: timeInput.optional(),
      to: timeInput.optional(),
      limit: z.number().int().min(1).max(100).default(20),
    })
    .strict()
    .refine((v) => (v.from === undefined) === (v.to === undefined), {
      message: 'Give both from and to, or neither.',
    }),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const jobs = await ctx.api.jobs(ctx.delegation, organisationId, {
      device_id: input.device_id,
      from: utc(input.from),
      to: utc(input.to),
    });

    const { items, total, truncated } = boundedList(
      jobs.filter((job) => !input.status || job.status === input.status),
      input.limit,
    );

    return { jobs: items.map(brief), total, truncated };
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

export const createJobs = defineTool({
  name: 'create_jobs',
  title: 'Start or plan jobs',
  access: 'write',
  description:
    "Starts, plans or adds jobs on one or more devices, all or none. Without starts_at a job starts now; in the future it is only planned; in the past with ends_at it is a finished job that was missed. Starting a job ends the one running on that device at the same moment. Values are optional except the keys get_context marks required. Take operator and item names from list_pick_lists; a list entry fills in the keys it sets. Don't copy values from an earlier job unless asked.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      jobs: z
        .array(
          z
            .object({
              device_id: idInput('Device'),
              starts_at: timeInput.optional(),
              ends_at: timeInput.optional(),
              values: z.array(valueInput).max(50).default([]),
            })
            .strict(),
        )
        .min(1)
        .max(50),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const parts = await Promise.all(
      input.jobs.map(async ({ device_id: id, starts_at: start, ends_at: end, values }) => {
        const details = values.map(({ key, value }) => `${key} ${value ?? 'empty'}`).join(', ');

        return `"${await nameOf('device', ctx, organisationId, id)}"${details ? ` (${details})` : ''} from ${start ?? 'now'}${end ? ` to ${end}` : ''}`;
      }),
    );

    return `Create ${parts.length === 1 ? 'a job' : `${parts.length} jobs`} on ${parts.join('; ')}. A job running there ends at that time.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const jobs = await ctx.api.createJobs(ctx.delegation, organisationId, {
      jobs: input.jobs.map((job) => ({ ...job, starts_at: utc(job.starts_at), ends_at: utc(job.ends_at) })),
    });

    return { created: jobs.map(brief) };
  },
});

export const startJob = defineTool({
  name: 'start_job',
  title: 'Start or resume a job',
  access: 'write',
  description:
    'Starts a planned job or resumes a paused one, now or at a past time, optionally on another device. Ends the job running on that device at the same moment.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_id: idInput('Job'),
      at: timeInput.optional(),
      device_id: idInput('Device').optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const device = input.device_id
      ? ` on "${await nameOf('device', ctx, organisationId, input.device_id)}"`
      : '';

    return `Start ${await describeJob(ctx, organisationId, input.job_id)}${device} at ${input.at ?? 'this moment'}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return {
      started: brief(
        await ctx.api.startJob(ctx.delegation, organisationId, input.job_id, {
          at: utc(input.at),
          device_id: input.device_id,
        }),
      ),
    };
  },
});

export const updateJob = defineTool({
  name: 'update_job',
  title: 'Edit, pause or end a job',
  access: 'write',
  description:
    "Changes a job. Values correct the whole job, or count from `at` when something really changed during it (a new operator). ended_at ends it, null reopens it, and paused with ended_at keeps it open to resume with start_job. Ending clears the job's details from the device (ideal rate and counts per unit stay). A new item on the machine is a new job: use create_jobs. planned_start and planned_end move a job that has not started. Add rejected pieces with add_job_rejects, not the rejected value.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_id: idInput('Job'),
      values: z.array(valueInput).max(50).optional(),
      at: timeInput.optional(),
      ended_at: timeInput.nullable().optional(),
      paused: z.boolean().optional(),
      planned_start: timeInput.optional(),
      planned_end: timeInput.optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const changes = [
      ...(input.values ?? []).map(
        ({ key, value }) => `${key} → ${value ?? 'empty'}${input.at ? ` from ${input.at}` : ''}`,
      ),
      input.ended_at && `${input.paused ? 'pause' : 'end'} it at ${input.ended_at}`,
      input.ended_at === null && 'open it again',
      input.planned_start && `plan it for ${input.planned_start}`,
      input.planned_end && `plan its end for ${input.planned_end}`,
    ].filter(Boolean);

    return `Change ${await describeJob(ctx, organisationId, input.job_id)}: ${changes.join(', ')}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const job = await jobOf(ctx, organisationId, input.job_id);

    const run = job.runs.at(-1);

    const updated = run
      ? await ctx.api.updateJobRun(ctx.delegation, organisationId, run.id, {
          values: input.values,
          at: utc(input.at),
          ended_at: input.ended_at === null ? null : utc(input.ended_at),
          paused: input.paused,
        })
      : await ctx.api.updateJob(ctx.delegation, organisationId, job.id, {
          values: input.values,
          planned_start: utc(input.planned_start),
          planned_end: utc(input.planned_end),
        });

    return { updated: brief(updated) };
  },
});

/** The run of a job that rejects are recorded on: the latest. */
async function lastRun(ctx: ToolContext, organisationId: string, id: string) {
  const run = (await jobOf(ctx, organisationId, id)).runs.at(-1);

  if (!run) {
    throw new ToolError('not_found', 'That job has not started.');
  }

  return run;
}

export const addJobRejects = defineTool({
  name: 'add_job_rejects',
  title: 'Add rejected pieces',
  access: 'write',
  description:
    "Records pieces rejected on a job ('5 rejected on Loom 3, weaving fault'). Adds to what is already recorded. `values` are keys from `reject` in get_context (reject_reason, and any other the device asks for), with names from list_pick_lists. Give operator only when the job had several operators and the user says who made them.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_id: idInput('Job'),
      quantity: z.number().positive(),
      values: z.array(valueInput).max(20).default([]),
      operator: z.string().trim().max(120).optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const why = input.values.map(({ value }) => value).filter((value) => value !== null);

    return `Add ${input.quantity} rejected${why.length > 0 ? ` (${why.join(', ')})` : ''} to ${await describeJob(ctx, organisationId, input.job_id)}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const run = await lastRun(ctx, organisationId, input.job_id);

    const job = await ctx.api.addJobRejects(ctx.delegation, organisationId, run.id, {
      quantity: input.quantity,
      values: input.values,
      operator: input.operator,
    });

    return { rejects: brief(job).rejects };
  },
});

export const deleteJob = defineTool({
  name: 'delete_job',
  title: 'Delete job',
  access: 'write',
  description: 'Deletes a job with its runs and the details it set.',
  input: z.object({ organisation_id: organisationIdInput, job_id: idInput('Job') }).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Delete ${await describeJob(ctx, organisationId, input.job_id)}, with the values and rejects recorded on it.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteJob(ctx.delegation, organisationId, input.job_id);

    return { deleted: true };
  },
});

export const deleteJobReject = defineTool({
  name: 'delete_job_reject',
  title: 'Remove a reject entry',
  access: 'write',
  description: 'Removes one entry of rejected pieces from a job. Entry ids are in list_jobs.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      job_id: idInput('Job'),
      reject_id: idInput('Reject entry'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const job = await jobOf(ctx, organisationId, input.job_id);

    const entry = job.runs.flatMap((run) => run.rejects).find((r) => r.id === input.reject_id);

    return `Remove ${entry ? `the entry of ${entry.quantity} rejected` : 'a reject entry'} from ${await describeJob(ctx, organisationId, input.job_id)}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const job = await jobOf(ctx, organisationId, input.job_id);

    const run = job.runs.find((item) => item.rejects.some((r) => r.id === input.reject_id));

    if (!run) {
      throw new ToolError('not_found', "That entry isn't on this job.");
    }

    const updated = await ctx.api.deleteJobReject(ctx.delegation, organisationId, run.id, input.reject_id);

    return { deleted: input.reject_id, rejects: brief(updated).rejects };
  },
});

export const tools = [
  listJobs,
  listPickLists,
  createJobs,
  startJob,
  updateJob,
  addJobRejects,
  deleteJobReject,
  deleteJob,
];
