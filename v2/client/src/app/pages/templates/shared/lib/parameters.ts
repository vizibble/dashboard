import { metricDataTypeSchema } from '@vizibble/shared/templates';

import type {
  MetricDataType,
  Parameter,
  Template,
  TemplateParameter,
  TemplateParameterInput,
} from '@/app/pages/templates/shared/types';

export const DATA_TYPE_LABELS: Record<MetricDataType, string> = {
  number: 'Number',
  integer: 'Whole number',
  boolean: 'Yes / No',
  string: 'Text',
};

/** Data types in the order they are offered. */
export const DATA_TYPES: MetricDataType[] = ['number', 'integer', 'boolean', 'string'];

/** Type guard for a metric data type. */
export function isMetricDataType(value: string): value is MetricDataType {
  return metricDataTypeSchema.safeParse(value).success;
}

const PARAMETER_KEY_PATTERN = /^[a-zA-Z][a-zA-Z0-9_.-]*$/;

/**
 * Whether the key is a valid telemetry key: a letter first, then letters, digits, dots, underscores or
 * dashes.
 */
export function isValidParameterKey(key: string) {
  return PARAMETER_KEY_PATTERN.test(key);
}

/** "Flow rate (L/min)" → "flow_rate_l_min": a valid, readable telemetry key. */
export function toParameterKey(label: string) {
  // Names in Hindi, Tamil and so on have no Latin letters; the key is internal, so number them.
  if (label.trim() && !/[a-z]/i.test(label.normalize('NFKD'))) {
    const code = [...label.trim()].reduce(
      (hash, letter) => (hash * 31 + (letter.codePointAt(0) ?? 0)) >>> 0,
      7,
    );

    return `field_${code.toString(36)}`;
  }

  const key = label
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/^[^a-z]+/, '');

  return key.slice(0, 100);
}

type ParameterFields = Pick<
  TemplateParameterInput,
  'key' | 'label' | 'kind' | 'data_type' | 'unit' | 'symbol' | 'formula'
>;

function buildParameterInput(parameterId: string, source: ParameterFields) {
  const parameter: TemplateParameterInput = {
    parameter_id: parameterId,
    key: source.key,
    label: source.label,
    kind: source.kind,
    data_type: source.data_type,
    unit: source.unit,
    symbol: source.symbol,
    formula: source.formula,
  };

  return parameter;
}

/** Template parameter input for a reading picked from the catalogue. */
export function parameterFromDefinition(definition: Parameter): TemplateParameterInput {
  return buildParameterInput(definition.id, definition);
}

/** Input for saving an existing template parameter again. */
export function toParameterInput(parameter: TemplateParameter): TemplateParameterInput {
  return buildParameterInput(parameter.parameter_id, parameter);
}

export const PARAMETER_RESULTS_ID = 'parameter-search-results';

/** DOM id of a search result option, shared by the input's aria-activedescendant and the option. */
export function parameterOptionId(index: number) {
  return `param-option-${index}`;
}

/** Catalogue entries not yet selected that match the search term. */
export function searchDefinitions(definitions: Parameter[], query: string, selectedKeys: Set<string>) {
  const term = query.trim().toLowerCase();

  return definitions
    .filter((definition) => !selectedKeys.has(definition.key))
    .filter((definition) => matchesTerm(definition, term));
}

function matchesTerm(definition: Parameter, term: string) {
  if (!term) {
    return true;
  }
  if (definition.label.toLowerCase().includes(term)) {
    return true;
  }
  if (definition.unit?.toLowerCase().includes(term)) {
    return true;
  }
  if (definition.symbol?.toLowerCase().includes(term)) {
    return true;
  }
  if (definition.key.includes(term)) {
    return true;
  }

  return false;
}

/** How many of the template's saved parameters are missing from the edited list. */
export function countRemovedParameters(saved: TemplateParameter[], edited: TemplateParameterInput[]) {
  const editedKeys = new Set(edited.map((parameter) => parameter.key));

  return saved.filter((parameter) => !editedKeys.has(parameter.key)).length;
}

/** One sentence describing a template's running rule. */
export function describeRunRule(template: Template) {
  const label = template.parameters.find((item) => item.key === template.run_metric_key)?.label;

  if (!label || !template.run_rule) {
    return 'Not set. Set it to see running, idle and off time, stops and OEE for these machines.';
  }
  const off = `No data for ${template.off_after_minutes} minutes means off.`;

  if (template.run_rule === 'above') {
    return `Running while ${label} is above ${template.run_threshold ?? 0}. ${off}`;
  }

  return `Running while ${label} keeps counting up. ${off}`;
}
