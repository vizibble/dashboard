import type { RecordedOn } from '@vizibble/shared/context';
import { metricDataTypeSchema } from '@vizibble/shared/templates';

import type {
  MetricDataType,
  Parameter,
  Template,
  TemplateParameter,
  TemplateParameterInput,
} from '@/app/pages/templates/shared/types';

/** How a detail the team fills in behaves. */
export type DetailRules = Pick<Parameter, 'recorded_on' | 'uses_list' | 'starts_job' | 'filled_by'>;

export const NO_RULES: DetailRules = {
  recorded_on: 'device',
  uses_list: false,
  starts_job: false,
  filled_by: null,
};

/** Where the team fills a detail in. */
export const RECORDED_ON_LABELS: Record<RecordedOn, string> = {
  device: 'On the job',
  stop: 'On a stop',
  reject: 'On a rejection',
};

/** A template's details, grouped by the form that asks for them. */
export const DETAIL_GROUPS: { recordedOn: RecordedOn; title: string }[] = [
  { recordedOn: 'device', title: 'Job details' },
  { recordedOn: 'stop', title: 'Stop details' },
  { recordedOn: 'reject', title: 'Rejection details' },
];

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
  'key' | 'label' | 'kind' | 'data_type' | 'unit' | 'symbol' | 'formula' | 'recorded_on' | 'required'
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
    recorded_on: source.recorded_on,
    required: source.required,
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

/** A template's running rule in words, or null when it is not set. */
export function describeRunRule(template: Template) {
  const metric = template.parameters.find((item) => item.key === template.run_metric_key);

  if (!metric || !template.run_rule) {
    return null;
  }

  const idle =
    template.idle_after_minutes > 1 ? `Idle after ${template.idle_after_minutes} minutes stopped. ` : '';

  const off = `${idle}Off after ${template.off_after_minutes} minutes without data`;

  // Saved as "above 0.5", which means nothing to a reader.
  if (metric.data_type === 'boolean') {
    return { running: `Running while ${metric.label} is on`, off };
  }

  if (template.run_rule === 'above') {
    const limit = [template.run_threshold ?? 0, metric.unit].filter((part) => part !== null).join(' ');

    return { running: `Running while ${metric.label} is above ${limit}`, off };
  }

  return { running: `Running while ${metric.label} keeps counting up`, off };
}
