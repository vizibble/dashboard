import type {
  AlertCalculation,
  AlertFrequency,
  AlertOperator,
  AlertSeverity,
} from '@/app/pages/alerts/shared/types';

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

export const OPERATOR_LABELS: Record<AlertOperator, string> = {
  above: 'Above',
  at_or_above: 'At or above',
  below: 'Below',
  at_or_below: 'At or below',
};

export const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  warning: 'Warning',
  critical: 'Critical',
};
