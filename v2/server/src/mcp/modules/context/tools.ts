import { z } from 'zod';

import { defineTool } from '@/mcp/server/define-tool';
import { idInput, nameOf, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';

export const getContext = defineTool({
  name: 'get_context',
  title: 'Machine context',
  description:
    "A machine's context: each key its template has (operator, item, grade, target, ideal_rate, counts_per_unit…) with its value now, and its changes from 7 days ago, including planned ones (in the future).",
  input: z.object({ organisation_id: organisationIdInput, device_id: idInput('Machine') }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const context = await ctx.api.deviceContext(ctx.delegation, organisationId, input.device_id);

    return {
      current: context.current.map(({ key, label, data_type, value, since }) => ({
        key,
        label,
        type: data_type,
        value,
        since: since?.toISOString() ?? null,
      })),
      changes: context.changes.slice(0, 50).map((change) => ({
        key: change.key,
        value: change.value,
        at: change.at.toISOString(),
        by: change.source === 'device' ? 'device' : (change.set_by ?? 'user'),
      })),
    };
  },
});

export const setContext = defineTool({
  name: 'set_context',
  title: 'Set machine context',
  access: 'write',
  description:
    "Sets one or more context keys on a machine, now or at another time: a past time corrects history, a future time plans the change ('Ravi on Loom 3 from 2pm, grade A, target 500'). Keys must be from get_context; null clears a key. Only the keys given change.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Machine'),
      values: z
        .array(
          z
            .object({
              key: z.string().trim().min(1).max(100),
              value: z.union([z.string().trim().min(1).max(160), z.number().finite(), z.null()]),
            })
            .strict(),
        )
        .min(1)
        .max(20),
      at: z.iso.datetime({ offset: true }).optional().describe('Defaults to now.'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const device = await nameOf('device', ctx, organisationId, input.device_id);

    const values = input.values.map(({ key, value }) =>
      value === null ? `clear ${key}` : `${key} ${value}`,
    );

    return `On "${device}" set ${values.join(', ')} ${input.at ? `from ${input.at}` : 'now'}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const context = await ctx.api.setContext(ctx.delegation, organisationId, input.device_id, {
      values: input.values,
      at: input.at ? new Date(input.at).toISOString() : undefined,
    });

    return {
      set: context.current
        .filter((key) => input.values.some((value) => value.key === key.key))
        .map(({ key, value }) => ({ key, value })),
    };
  },
});

export const tools = [getContext, setContext];
