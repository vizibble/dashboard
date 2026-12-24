import { defaultCalculation, saveAlertSchema } from '@vizibble/shared/alerts';

import type {
  AlertCalculation,
  AlertDetail,
  AlertFrequency,
  AlertInput,
  AlertOperator,
  AlertSource,
} from '@/app/pages/alerts/shared/types';

/** An alert being edited. The limit stays text while typing so "-" or "1." aren't rejected. */
export type AlertDraft = {
  name: string;
  enabled: boolean;
  sources: AlertSource[];
  metric_key: string;
  operator: AlertOperator;
  threshold: string;
  frequency: AlertFrequency;
  calculation: AlertCalculation;
  recipients: string[];
};

/** A new alert: enabled, a warning, with nothing chosen yet. */
export function emptyAlertDraft(): AlertDraft {
  return {
    name: '',
    enabled: true,
    sources: [],
    metric_key: '',
    operator: 'above',
    threshold: '',
    frequency: 'instant',
    calculation: 'latest',
    recipients: [],
  };
}

/** Editable draft of a saved alert. */
export function draftFromAlert(alert: AlertDetail): AlertDraft {
  return {
    name: alert.name,
    enabled: alert.enabled,
    sources: alert.sources,
    metric_key: alert.metric_key,
    operator: alert.operator,
    threshold: alert.threshold?.toString() ?? '',
    frequency: alert.frequency,
    calculation: alert.calculation,
    recipients: alert.recipients,
  };
}

/** Picking how often to check also picks what is compared; a chosen summary is kept between periods. */
export function withFrequency(draft: AlertDraft, frequency: AlertFrequency): AlertDraft {
  const keepsChoice = frequency !== 'instant' && draft.calculation !== 'latest';

  const calculation = keepsChoice ? draft.calculation : defaultCalculation(frequency);

  return { ...draft, frequency, calculation };
}

/** Watching a job detail for a change needs no limit. */
const needsLimit = (draft: AlertDraft) => draft.operator !== 'changed' && numberOf(draft.threshold) === null;

function numberOf(value: string) {
  const parsed = Number(value);

  return value.trim() !== '' && Number.isFinite(parsed) ? parsed : null;
}

/** Request body for saving an alert draft. */
export function toAlertInput(draft: AlertDraft): AlertInput {
  return {
    name: draft.name,
    enabled: draft.enabled,
    sources: draft.sources,
    metric_key: draft.metric_key,
    operator: draft.operator,
    threshold: draft.operator === 'changed' ? null : (numberOf(draft.threshold) ?? 0),
    frequency: draft.frequency,
    calculation: draft.calculation,
    recipients: draft.recipients,
  };
}

/** "Oven temperature above 200", used when the alert isn't named. */
export function suggestAlertName(draft: AlertDraft, metricLabel: string | undefined) {
  if (draft.operator === 'changed') {
    return `${metricLabel ?? draft.metric_key} changed`;
  }
  const direction = draft.operator === 'above' || draft.operator === 'at_or_above' ? 'above' : 'below';

  return `${metricLabel ?? draft.metric_key} ${direction} ${draft.threshold.trim()}`.trim();
}

/** What is saved: the draft, with a blank name replaced by the suggested one. */
export function savedAlertInput(draft: AlertDraft, suggestedName: string): AlertInput {
  return { ...toAlertInput(draft), name: draft.name.trim() || suggestedName };
}

/** The draft as the preview accepts it, or null while the parameter or limit is missing. */
export function previewInput(draft: AlertDraft, suggestedName: string): AlertInput | null {
  if (!draft.metric_key || needsLimit(draft)) {
    return null;
  }

  return { ...savedAlertInput(draft, suggestedName), recipients: [] };
}

/** The builder's sections, in order. Every field belongs to exactly one. */
export const ALERT_SECTIONS = ['condition', 'recipients'] as const;

/** A section of the alert builder. */
export type AlertSection = (typeof ALERT_SECTIONS)[number];

const SECTION_OF_FIELD: Record<string, AlertSection> = {
  name: 'condition',
  enabled: 'condition',
  recipients: 'recipients',
};

/** A problem that blocks saving, tied to the section where it is fixed. */
export type AlertIssue = { section: AlertSection; field: string; message: string };

/** Everything that blocks saving, in section order. */
export function alertIssues(draft: AlertDraft): AlertIssue[] {
  const issues: AlertIssue[] = [];

  if (!draft.metric_key) {
    issues.push({ section: 'condition', field: 'metric_key', message: 'Choose a reading' });
  }
  if (needsLimit(draft)) {
    issues.push({ section: 'condition', field: 'threshold', message: 'Enter a limit' });
  }
  const result = saveAlertSchema.safeParse({ ...toAlertInput(draft), name: draft.name.trim() || 'Alert' });

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? '');

      if (field !== 'metric_key' && field !== 'threshold') {
        issues.push({ section: SECTION_OF_FIELD[field] ?? 'condition', field, message: issue.message });
      }
    }
  }

  return issues.sort((a, b) => ALERT_SECTIONS.indexOf(a.section) - ALERT_SECTIONS.indexOf(b.section));
}
