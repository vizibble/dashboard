import { z } from 'zod';

import { defineTool } from '@/mcp/define-tool';
import {
  idInput,
  metricKeyInput,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
} from '@/mcp/results';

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
    'Creates a device template with its parameters. Reuse keys from list_metric_catalogue where possible.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: nameInput,
      description: z.string().trim().max(2000).optional(),
      parameters: z.array(parameterInput).min(1).max(50),
    })
    .strict(),
  async describe(input) {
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
  title: 'Rename template',
  access: 'write',
  description: "Changes a template's name or description.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      template_id: idInput('Template'),
      name: nameInput.optional(),
      description: z.string().trim().max(2000).optional(),
    })
    .strict()
    .refine((v) => v.name || v.description !== undefined, {
      message: 'Say what to change: name or description.',
    }),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const current = await nameOf('template', ctx, organisationId, input.template_id);
    return input.name
      ? `Rename template "${current}" to "${input.name}".`
      : `Update the description of template "${current}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const template = await ctx.api.updateTemplate(ctx.delegation, organisationId, input.template_id, {
      name: input.name,
      description: input.description,
    });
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
      parameters: z.array(parameterInput).max(50),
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
  description: 'Deletes a template that no device uses.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      template_id: idInput('Template'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Delete template "${await nameOf('template', ctx, organisationId, input.template_id)}".`;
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
