import { z } from 'zod';

import { defineTool } from '@/mcp/server/define-tool';
import {
  idInput,
  metricKeyInput,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
} from '@/mcp/server/results';

const dataTypes = ['number', 'integer', 'string', 'boolean'] as const;

const parameterInput = z
  .object({
    key: metricKeyInput,
    label: nameInput,
    data_type: z
      .enum(dataTypes)
      .describe('number/integer for measurements; boolean for on/off; string for text states.'),
    unit: z.string().trim().max(40).optional().describe('Unit name, e.g. Celsius.'),
    symbol: z.string().trim().max(40).optional().describe('Unit symbol, e.g. °C.'),
    required: z
      .boolean()
      .optional()
      .describe('Job, stop and reject details only: must be filled in. Leave out to keep as it is.'),
  })
  .strict();

export const listTemplates = defineTool({
  name: 'list_templates',
  title: 'List device templates',
  description:
    'Lists device templates (the parameter sets devices record) with parameter and device counts. Use to find a template id before creating a device.',
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return {
      templates: await ctx.api.templates(ctx.delegation, organisationId),
    };
  },
});

export const getTemplate = defineTool({
  name: 'get_template',
  title: 'Template details',
  description: "Returns a template's parameters (key, label, data type, unit) and how many devices use it.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      template_id: idInput('Template'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return await ctx.api.template(ctx.delegation, organisationId, input.template_id);
  },
});

export const createTemplate = defineTool({
  name: 'create_template',
  title: 'Create template',
  access: 'write',
  description:
    'Creates a device template with its parameters. Use keys from list_device_metrics (without a device); create missing ones with create_metric first. Job details are added only if listed: for a device that makes pieces include operator, item, target, rejected, ideal_rate, counts_per_unit, stop_reason (required) and reject_reason; leave them out for meters and sensors.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: nameInput,
      description: z.string().trim().max(2000).optional(),
      parameters: z.array(parameterInput).min(1).max(200),
    })
    .strict(),
  describe(input) {
    return `Create template "${input.name}" with ${input.parameters.length} parameter(s): ${input.parameters.map((p) => p.label).join(', ')}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const template = await ctx.api.createTemplate(ctx.delegation, organisationId, {
      name: input.name,
      description: input.description ?? null,
      parameters: input.parameters,
    });

    return {
      created: {
        id: template.id,
        name: template.name,
        parameters: template.parameters.length,
      },
    };
  },
});

export const updateTemplate = defineTool({
  name: 'update_template',
  title: 'Update template',
  access: 'write',
  description:
    "Changes a template's name or description, its output (output_metric_key), or its running rule. The running rule says when a device counts as running: run_rule 'changes' (the reading changes, e.g. a counter going up) or 'above' (the reading is above run_threshold), using run_metric_key. Send run_metric_key, run_rule and run_threshold as null to turn it off. off_after_minutes (1 to 1440) is how long without readings before the device shows as off. idle_after_minutes (1 to 1440) is how long it must not be working before it counts as idle; shorter pauses count as running. Target, ideal rate and counts per unit are context (set_context); rejects come from job cards. None are template settings. OEE and Running timeline widgets need a running rule.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      template_id: idInput('Template'),
      name: nameInput.optional(),
      description: z.string().trim().max(2000).optional(),
      run_metric_key: z.string().trim().min(1).max(100).nullable().optional(),
      run_rule: z.enum(['changes', 'above']).nullable().optional(),
      run_threshold: z.number().finite().nullable().optional(),
      off_after_minutes: z.number().int().min(1).max(1440).optional(),
      idle_after_minutes: z.number().int().min(1).max(1440).optional(),
      output_metric_key: metricKeyInput
        .nullable()
        .optional()
        .describe('What output and OEE are counted in: a metric of the template that adds_up, such as kg.'),
    })
    .strict()
    .refine((v) => Object.keys(v).some((k) => k !== 'organisation_id' && k !== 'template_id'), {
      message: 'Say what to change.',
    })
    .refine(
      (v) => {
        if (v.run_rule === undefined && v.run_metric_key === undefined && v.run_threshold === undefined) {
          return true;
        }
        if (v.run_rule === null) {
          return !v.run_metric_key && v.run_threshold == null;
        }
        if (v.run_rule === 'changes') {
          return Boolean(v.run_metric_key) && v.run_threshold == null;
        }
        if (v.run_rule === 'above') {
          return Boolean(v.run_metric_key) && v.run_threshold != null;
        }

        return false;
      },
      {
        message:
          "Set the whole running rule together: 'changes' needs run_metric_key only; 'above' needs run_metric_key and run_threshold; null for all three turns it off.",
      },
    ),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const current = await nameOf('template', ctx, organisationId, input.template_id);

    return input.name ? `Rename template "${current}" to "${input.name}".` : `Update template "${current}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const { organisation_id: _o, template_id: _t, ...changes } = input;

    const template = await ctx.api.updateTemplate(ctx.delegation, organisationId, input.template_id, changes);

    return { updated: { id: template.id, name: template.name } };
  },
});

export const setTemplateParameters = defineTool({
  name: 'set_template_parameters',
  title: 'Set template parameters',
  access: 'write',
  description:
    "Replaces a template's full parameter list (include existing parameters you want to keep; get them with get_template). Devices on the template switch to the new configuration; past readings keep their labels.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      template_id: idInput('Template'),
      parameters: z.array(parameterInput).max(200),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const current = await ctx.api.template(ctx.delegation, organisationId, input.template_id);

    const before = new Set(current.parameters.map((p) => p.key));

    const after = new Set(input.parameters.map((p) => p.key));

    const added = [...after].filter((k) => !before.has(k));

    const removed = [...before].filter((k) => !after.has(k));

    const parts = [
      added.length ? `add ${added.join(', ')}` : '',
      removed.length ? `remove ${removed.join(', ')}` : '',
    ].filter(Boolean);

    return `Change parameters of template "${current.name}" (${current.device_count} device(s))${parts.length ? `: ${parts.join('; ')}` : ''}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const template = await ctx.api.replaceTemplateParameters(
      ctx.delegation,
      organisationId,
      input.template_id,
      input.parameters,
    );

    return {
      updated: {
        id: template.id,
        name: template.name,
        parameters: template.parameters.map((p) => p.key),
      },
    };
  },
});

export const deleteTemplate = defineTool({
  name: 'delete_template',
  title: 'Delete template',
  access: 'write',
  description: 'Deletes a template no device uses. Dashboards made for the template go too.',
  input: z.object({ organisation_id: organisationIdInput, template_id: idInput('Template') }).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Delete template "${await nameOf('template', ctx, organisationId, input.template_id)}". Dashboards made for it go too, and this cannot be undone.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteTemplate(ctx.delegation, organisationId, input.template_id);

    return { deleted: input.template_id };
  },
});

export const tools = [
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  setTemplateParameters,
  deleteTemplate,
];
