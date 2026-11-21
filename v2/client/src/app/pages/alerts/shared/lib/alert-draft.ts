import { defaultCalculation, saveAlertSchema } from '@vizibble/shared/alerts';

import type {
  AlertCalculation,
  AlertDetail,
  AlertFrequency,
  AlertInput,
  AlertOperator,
  AlertSeverity,
  AlertSource,
} from '@/app/pages/alerts/shared/types';

/** An alert being edited. The limit stays text while typing so "-" or "1." aren't rejected. */
export type AlertDraft = {
  name: string;
  severity: AlertSeverity;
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
    severity: 'warning',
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
    severity: alert.severity,
    enabled: alert.enabled,
    sources: alert.sources,
    metric_key: alert.metric_key,
    operator: alert.operator,
    threshold: String(alert.threshold),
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

function numberOf(value: string) {
  const parsed = Number(value);

  return value.trim() !== '' && Number.isFinite(parsed) ? parsed : null;
}

/** Request body for saving an alert draft. */
export function toAlertInput(draft: AlertDraft): AlertInput {
  return {
    name: draft.name,
    severity: draft.severity,
    enabled: draft.enabled,
    sources: draft.sources,
    metric_key: draft.metric_key,
    operator: draft.operator,
    threshold: numberOf(draft.threshold) ?? 0,
    frequency: draft.frequency,
    calculation: draft.calculation,
    recipients: draft.recipients,
  };
}

/** "Oven temperature above 200", used when the alert isn't named. */
export function suggestAlertName(draft: AlertDraft, metricLabel: string | undefined) {
  const direction = draft.operator === 'above' || draft.operator === 'at_or_above' ? 'above' : 'below';

  return `${metricLabel ?? draft.metric_key} ${direction} ${draft.threshold.trim()}`.trim();
}

/** What is saved: the draft, with a blank name replaced by the suggested one. */
export function savedAlertInput(draft: AlertDraft, suggestedName: string): AlertInput {
  return { ...toAlertInput(draft), name: draft.name.trim() || suggestedName };
}

/** The draft as the preview accepts it, or null while the parameter or limit is missing. */
export function previewInput(draft: AlertDraft, suggestedName: string): AlertInput | null {
  if (!draft.metric_key || numberOf(draft.threshold) === null) {
    return null;
  }

  return { ...savedAlertInput(draft, suggestedName), recipients: [] };
}

/** The builder's sections, in order. Every field belongs to exactly one. */
export const ALERT_SECTIONS = ['details', 'condition', 'recipients'] as const;

/** A section of the alert builder. */
export type AlertSection = (typeof ALERT_SECTIONS)[number];

const SECTION_OF_FIELD: Record<string, AlertSection> = {
  name: 'details',
  severity: 'details',
  enabled: 'details',
  recipients: 'recipients',
};

/** A problem that blocks saving, tied to the section where it is fixed. */
export type AlertIssue = { section: AlertSection; message: string };

/** Everything that blocks saving, in section order. */
export function alertIssues(draft: AlertDraft): AlertIssue[] {
  const issues: AlertIssue[] = [];

  if (!draft.metric_key) {
    issues.push({ section: 'condition', message: 'Choose a reading' });
  }
  if (numberOf(draft.threshold) === null) {
    issues.push({ section: 'condition', message: 'Enter a limit' });
  }
  const result = saveAlertSchema.safeParse({ ...toAlertInput(draft), name: draft.name.trim() || 'Alert' });

  if (!result.success) {
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? '');

      if (field !== 'metric_key' && field !== 'threshold') {
        issues.push({ section: SECTION_OF_FIELD[field] ?? 'condition', message: issue.message });
      }
    }
  }

  return issues.sort((a, b) => ALERT_SECTIONS.indexOf(a.section) - ALERT_SECTIONS.indexOf(b.section));
}
