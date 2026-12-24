import { type AlertLimitOperator, describeAlertCondition, deviceStateMetric } from '@vizibble/shared/alerts';

import type { AlertCalculation, AlertFrequency, AlertSummary } from '@/app/pages/alerts/shared/types';

/** "Average temperature is above 80", from what the alert list knows. */
export function alertCondition(alert: AlertSummary) {
  return describeAlertCondition(
    alert,
    deviceStateMetric(alert.metric_key) ?? { label: alert.metric_key, unit: null },
  );
}

export const FREQUENCY_LABELS: Record<AlertFrequency, string> = {
  instant: 'Instant',
  hourly: 'Every hour',
  daily: 'Every day',
  weekly: 'Every week',
};

export const CALCULATION_LABELS: Record<AlertCalculation, string> = {
  latest: 'Latest reading',
  avg: 'Average',
  min: 'Lowest',
  max: 'Highest',
  sum: 'Total',
};

export const OPERATOR_LABELS: Record<AlertLimitOperator, string> = {
  above: 'Above',
  at_or_above: 'At or above',
  below: 'Below',
  at_or_below: 'At or below',
};
