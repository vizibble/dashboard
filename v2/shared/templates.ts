import { z } from 'zod';

import { descriptionSchema, metricKeySchema, nameSchema } from './common';
import { recordedOn } from './context';
import { validateFormula } from './formula';

export const metricDataTypeSchema = z.enum(['number', 'integer', 'string', 'boolean']);

/** reading: sent by the device as telemetry. context: holds on a device until it changes (operator, target…). */
export const parameterKinds = ['reading', 'context', 'calculated'] as const;

export const parameterKindSchema = z.enum(parameterKinds);

const unitSchema = z.string().trim().max(40).nullable().optional();

/** One parameter of a template. */
export const templateParameterSchema = z
  .object({
    parameter_id: z.uuid(),
    key: metricKeySchema,
    label: nameSchema,
    kind: parameterKindSchema,
    data_type: metricDataTypeSchema,
    formula: z.string().trim().max(1000).nullable().optional(),
    unit: unitSchema,
    symbol: unitSchema,
    recorded_on: z.enum(recordedOn).optional(),
    required: z.boolean().optional(),
  })
  .strict();

const templateParameterRequestSchema = z
  .object({
    parameter_id: z.uuid().nullable().optional(),
    key: metricKeySchema.optional(),
    label: nameSchema.optional(),
    kind: parameterKindSchema.optional(),
    data_type: metricDataTypeSchema.optional(),
    formula: z.string().trim().max(1000).nullable().optional(),
    unit: unitSchema,
    symbol: unitSchema,
    recorded_on: z.enum(recordedOn).optional(),
    /** Must be filled in to start a job, or to save a stop or reject. Omitted: as it was. */
    required: z.boolean().optional(),
  })
  .strict()
  .refine((parameter) => parameter.parameter_id || parameter.key, 'A parameter or parameter key is required');

const parametersSchema = z
  .array(templateParameterRequestSchema)
  .max(200)
  .refine(
    (parameters) => {
      const ids = parameters.flatMap((parameter) => (parameter.parameter_id ? [parameter.parameter_id] : []));

      return new Set(ids).size === ids.length;
    },
    { message: 'Each parameter can only be used once in a template' },
  );

export const createTemplateSchema = z
  .object({
    name: nameSchema,
    description: descriptionSchema.optional(),
    parameters: parametersSchema.default([]),
  })
  .strict();

/** Key, kind and type stay fixed, so past data still reads the same. */
export const updateParameterSchema = z
  .object({
    label: nameSchema,
    unit: unitSchema,
    symbol: unitSchema,
    formula: z.string().trim().max(1000).nullable().optional(),
    uses_list: z.boolean().optional(),
    starts_job: z.boolean().optional(),
    filled_by: z.uuid().nullable().optional(),
  })
  .strict();

export const runRules = ['changes', 'above'] as const;

export const updateTemplateSchema = z
  .object({
    name: nameSchema.optional(),
    description: descriptionSchema.optional(),
    /** Running rule: the reading that shows the device is working. Null turns activity off. */
    run_metric_key: metricKeySchema.nullable().optional(),
    run_rule: z.enum(runRules).nullable().optional(),
    run_threshold: z.number().finite().nullable().optional(),
    off_after_minutes: z.number().int().min(1).max(1440).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const replaceTemplateParametersSchema = z.object({ parameters: parametersSchema }).strict();

/** Why these list and job rules can't go together, or undefined when they can. */
export function contextRulesProblem(rules: {
  kind: string;
  data_type: string;
  recorded_on: string;
  uses_list: boolean;
  starts_job: boolean;
  filled_by: string | null;
}) {
  if (
    rules.kind !== 'context' &&
    (rules.uses_list || rules.starts_job || rules.filled_by || rules.recorded_on !== 'device')
  ) {
    return 'Only details your team fills in can have these rules.';
  }
  if (rules.uses_list && rules.data_type !== 'string') {
    return 'Only text details can use a list.';
  }

  if (rules.starts_job && rules.recorded_on !== 'device') {
    return 'Only a job detail can start a new job.';
  }

  return rules.starts_job && rules.filled_by
    ? "A detail filled in from a list can't start a new job."
    : undefined;
}

/** A custom catalogue entry created by an organisation. */
export const createParameterSchema = z
  .object({
    key: metricKeySchema,
    label: nameSchema,
    kind: parameterKindSchema.default('reading'),
    data_type: metricDataTypeSchema,
    formula: z.string().trim().max(1000).nullable().optional(),
    unit: unitSchema,
    symbol: unitSchema,
    /** A running total (meter, counter): dashboards show its change over a period. */
    is_counter: z.boolean().default(false),
    /** Filled in on the device (a job detail), or on each stop or reject entry. */
    recorded_on: z.enum(recordedOn).default('device'),
    /** Picked from a list the organisation keeps, instead of typed. */
    uses_list: z.boolean().default(false),
    /** A new value ends the running job and starts the next. */
    starts_job: z.boolean().default(false),
    /** The list parameter whose chosen entry sets this one. */
    filled_by: z.uuid().nullable().default(null),
  })
  .strict()
  .refine(
    (value) => value.kind !== 'calculated' || (value.formula != null && value.formula.trim().length > 0),
    { message: 'Calculated parameters need a formula', path: ['formula'] },
  )
  .refine((value) => value.kind !== 'calculated' || !value.formula || validateFormula(value.formula).valid, {
    message: 'The formula is not valid. Use parameter keys, numbers, + - * / and brackets.',
    path: ['formula'],
  })
  .refine((value) => value.kind === 'calculated' || value.formula == null, {
    message: 'Only calculated parameters can have a formula',
    path: ['formula'],
  })
  .refine(
    (value) => value.kind !== 'calculated' || value.data_type === 'number' || value.data_type === 'integer',
    { message: 'Calculated parameters must use a numeric type', path: ['data_type'] },
  )
  .refine(
    (value) =>
      !value.is_counter ||
      (value.kind === 'reading' && (value.data_type === 'number' || value.data_type === 'integer')),
    { message: 'Only number readings can be running totals', path: ['is_counter'] },
  )
  .refine(
    (value) => value.kind === 'reading' || value.data_type === 'string' || value.data_type === 'number',
    {
      message: 'Context is text or a number',
      path: ['data_type'],
    },
  )
  .superRefine((value, ctx) => {
    const problem = contextRulesProblem(value);

    if (problem) {
      ctx.addIssue({ code: 'custom', message: problem, path: ['kind'] });
    }
  });

export type MetricDataType = z.infer<typeof metricDataTypeSchema>;
export type ParameterKind = z.infer<typeof parameterKindSchema>;
export type TemplateParameterInput = z.infer<typeof templateParameterSchema>;
export type TemplateParameterRequestInput = z.infer<typeof templateParameterRequestSchema>;
export type CreateTemplateInput = z.input<typeof createTemplateSchema>;
export type CreateTemplateValues = Omit<CreateTemplateInput, 'parameters'> & {
  parameters: TemplateParameterInput[];
};
export type UpdateTemplateInput = z.infer<typeof updateTemplateSchema>;
export type ReplaceTemplateParametersInput = z.infer<typeof replaceTemplateParametersSchema>;
export type UpdateParameterInput = z.input<typeof updateParameterSchema>;
export type CreateParameterInput = z.input<typeof createParameterSchema>;

// Responses

export const parameterSchema = z.object({
  id: z.string(),
  key: z.string(),
  label: z.string(),
  kind: parameterKindSchema,
  unit: z.string().nullable(),
  symbol: z.string().nullable(),
  data_type: metricDataTypeSchema,
  formula: z.string().nullable(),
  is_counter: z.boolean(),
  recorded_on: z.enum(recordedOn),
  uses_list: z.boolean(),
  starts_job: z.boolean(),
  filled_by: z.string().nullable(),
  is_built_in: z.boolean(),
});

export const templateParameterResponseSchema = z.object({
  id: z.string(),
  parameter_id: z.string(),
  key: z.string(),
  label: z.string(),
  kind: parameterKindSchema,
  data_type: metricDataTypeSchema,
  formula: z.string().nullable(),
  unit: z.string().nullable(),
  symbol: z.string().nullable(),
  recorded_on: z.enum(recordedOn),
  required: z.boolean(),
});

export const templateSummarySchema = z.object({
  id: z.string(),
  organization_id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  parameter_count: z.number().int(),
  device_count: z.number().int(),
});

export const templateSchema = z.object({
  id: z.string(),
  organization_id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  parameters: z.array(templateParameterResponseSchema),
  device_count: z.number().int(),
  run_metric_key: z.string().nullable(),
  run_rule: z.enum(runRules).nullable(),
  run_threshold: z.number().nullable(),
  off_after_minutes: z.number().int(),
});

export type Parameter = z.infer<typeof parameterSchema>;
export type TemplateParameter = z.infer<typeof templateParameterResponseSchema>;
export type TemplateSummary = z.infer<typeof templateSummarySchema>;
export type Template = z.infer<typeof templateSchema>;
