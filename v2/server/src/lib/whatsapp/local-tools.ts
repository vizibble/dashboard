import { tool } from '@openai/agents';
import { z } from 'zod';

import { vizibble, type Delegation, type VizibbleClient } from '@/lib/whatsapp/integration-client';

/**
 * The two tools that only make sense in a WhatsApp chat, so they live here rather than in
 * Vera: sending an image into the conversation, and choosing which organisation the chat is
 * about. Both still go through the integration API, so the user's own role applies.
 */

export type AssistantContext = {
  userId: string;
  delegation: Delegation;
  api: VizibbleClient;
  /** Delivers an image to the person in this conversation. The recipient is fixed by the channel, never chosen by a model. */
  sendImage: (png: Buffer, caption: string) => Promise<void>;
  requestId?: string;
  /** The user's organisations, for showing times in the right timezone. */
  organisations?: { id: string; timezone: string }[];
  /** Organisation the chat is about; changed by select_organisation, kept for the next message. */
  activeOrganisationId?: string | null;
  defaultOrganisationId?: string | null;
};

const MAX_DEVICES = 20;

const RANGES = [
  '1h',
  '6h',
  '24h',
  '7d',
  '30d',
  'today',
  'yesterday',
  'this_week',
  'this_month',
  'current_shift',
  'previous_shift',
] as const;

const chartInput = z.object({
  organisation_id: z.string().min(1).max(255).optional().describe('Omit to use the current organisation.'),
  metric_key: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,99}$/)
    .describe("Metric key, e.g. 'temperature'. Discover keys with list_device_metrics."),
  aggregation: z.enum(['avg', 'min', 'max', 'sum', 'count', 'increase']).default('avg'),
  chart_type: z.enum(['line', 'area', 'bar']).default('line'),
  device_ids: z.array(z.uuid()).max(MAX_DEVICES).optional(),
  location_id: z.uuid().optional().describe('Every machine in this location and its sub-locations.'),
  split_by_device: z.boolean().default(false).describe('One line per machine instead of one combined line.'),
  caption: z.string().trim().max(300).optional().describe('Short text shown under the image.'),
  period: z
    .enum(RANGES)
    .optional()
    .describe("Relative period in the organisation's timezone. Defaults to 24h."),
  from: z.iso.datetime({ offset: true }).optional().describe('Start of a custom range. Requires `to`.'),
  to: z.iso.datetime({ offset: true }).optional().describe('End of a custom range. Requires `from`.'),
});

const MAX_RANGE_DAYS = 366;

function jsonSchemaOf(input: z.ZodObject) {
  const schema = z.toJSONSchema(input) as {
    properties?: Record<string, Record<string, unknown>>;
    required?: string[];
  };

  return {
    type: 'object' as const,
    properties: schema.properties ?? {},
    required: schema.required ?? [],
    additionalProperties: true as const,
  };
}

function timeFields(input: z.infer<typeof chartInput>) {
  if (!input.from && !input.to) {
    return { time_range: input.period ?? '24h' };
  }
  if (!input.from || !input.to || input.period) {
    throw new Error('Use either a period, or both from and to.');
  }
  const from = new Date(input.from);

  const to = new Date(input.to);

  if (from >= to) {
    throw new Error('The start must be before the end.');
  }
  if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
    throw new Error('Ranges are limited to 366 days.');
  }

  return { time_range: 'custom', time_from: from.toISOString(), time_to: to.toISOString() };
}

/** Draws a chart with the server's report renderer and sends it into the chat. */
export function chartTool(context: AssistantContext) {
  return tool({
    name: 'send_chart',
    description:
      'Draws a chart of one metric over time (a line, area or bar chart; one line per machine when split_by_device is true) and sends it to the user in this chat as an image. Name the machines or the location. Use only when the user asks for a chart, graph or plot. For rankings across machines, answer in text.',
    // Non-strict JSON Schema keeps optional fields optional; the input is validated below.
    parameters: jsonSchemaOf(chartInput),
    strict: false,
    async execute(raw: unknown) {
      const parsed = chartInput.safeParse(raw);

      if (!parsed.success) {
        return { error: z.prettifyError(parsed.error) };
      }
      const input = parsed.data;

      if (!input.device_ids?.length && !input.location_id) {
        return { error: 'Name the machines or the location to chart.' };
      }
      const organisationId =
        input.organisation_id ?? context.activeOrganisationId ?? context.defaultOrganisationId;

      if (!organisationId) {
        return { error: 'Ask which organisation the user means, then pass organisation_id.' };
      }
      let time: ReturnType<typeof timeFields>;

      try {
        time = timeFields(input);
      } catch (error) {
        return { error: (error as Error).message };
      }

      const query = {
        id: 'chart',
        scope: {
          device_ids: input.device_ids ?? [],
          location_ids: input.location_id ? [input.location_id] : [],
          include_child_locations: true,
        },
        metric_key: input.metric_key,
        aggregation: input.aggregation,
        mode: 'series',
        bucket_size: 'auto',
        split_by_device: input.split_by_device,
        ...time,
      };

      try {
        const png = await context.api.renderChart(context.delegation, organisationId, {
          query,
          chart_type: input.chart_type,
        });

        await context.sendImage(png, input.caption ?? `${input.metric_key} (${input.aggregation})`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The chart could not be sent.';

        return { error: message };
      }

      return {
        sent: true,
        note: "The image is already in the chat. Add at most one short line of insight; don't repeat the figures.",
      };
    },
  });
}

/** Switches the chat to another organisation. The server confirms membership first. */
export function selectOrganisationTool(context: AssistantContext) {
  return tool({
    name: 'select_organisation',
    description:
      'Switches this conversation to another organisation the user belongs to. Use the id from list_organizations. After switching, pass that id as organisation_id in later tool calls in this answer.',
    parameters: z.object({ organisation_id: z.string().min(1).max(255) }),
    async execute({ organisation_id }) {
      try {
        const organisation = await vizibble.organisation(context.delegation, organisation_id);

        context.activeOrganisationId = organisation.id;

        return {
          selected: { id: organisation.id, name: organisation.name, role: organisation.role },
          note: `Pass organisation_id "${organisation.id}" in any further tool calls.`,
        };
      } catch {
        return { error: "That organisation isn't available to this user." };
      }
    },
  });
}
