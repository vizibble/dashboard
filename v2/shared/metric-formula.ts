import { z } from 'zod';

import { aggregations, metricKeySchema } from './common';
import { evaluateFormula, validateFormula } from './formula';

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

/**
 * Common schema for a single metric input within a multi-metric or formula definition.
 * Used identically across dashboards, alerts, and report blocks.
 */
export const configurableMetricInputSchema = z
  .object({
    id: z.string().min(1).max(60),
    alias: z.string().regex(/^[A-Z][0-9]?$/, 'Alias must be a capital letter optionally followed by a digit'),
    metric_key: metricKeySchema,
    aggregation: z.enum(aggregations),
    label: z.string().trim().max(60).nullable().optional(),
    multiplier: z.number().finite().nullable().optional(),
    offset: z.number().finite().nullable().optional(),
    sort_order: z.number().int().min(0).optional(),
  })
  .strict();

export type ConfigurableMetricInput = z.infer<typeof configurableMetricInputSchema>;

/**
 * Reusable schema fields for any entity that supports formula evaluation:
 * - widgets (KPI, line chart, bar chart, etc.)
 * - alert rules (derived condition thresholding)
 * - report blocks (KPI cards, charts, custom calculations)
 */
export const formulaConfigSchema = z.object({
  metrics: z.array(configurableMetricInputSchema).max(10).optional(),
  formula: z.string().max(200).nullable().optional(),
  unit_override: z.string().trim().max(20).nullable().optional(),
});

export type FormulaConfig = z.infer<typeof formulaConfigSchema>;

// ---------------------------------------------------------------------------
// Calculation & Evaluation Logic (DRY)
// ---------------------------------------------------------------------------

export type ScaledMetricDef = {
  alias: string;
  multiplier?: number | null;
  offset?: number | null;
};

/**
 * Scales a raw reading with its multiplier and offset.
 */
export function scaleMetricValue(
  value: number | null,
  metric: { multiplier?: number | null; offset?: number | null },
): number | null {
  if (value === null) {return null;}
  const mult = metric.multiplier ?? 1;

  const off = metric.offset ?? 0;

  return value * mult + off;
}

/**
 * Evaluates a set of raw device readings against a formula and its defined metric inputs.
 * Returns null if any required variable is unavailable or division by zero occurs.
 */
export function computeFormulaValue(
  formula: string,
  metrics: ScaledMetricDef[],
  getRawValue: (alias: string) => number | null,
): number | null {
  const vars: Record<string, number | null> = {};

  for (const m of metrics) {
    const raw = getRawValue(m.alias);

    vars[m.alias] = scaleMetricValue(raw, m);
  }

  return evaluateFormula(formula, vars);
}

export { evaluateFormula, validateFormula };
