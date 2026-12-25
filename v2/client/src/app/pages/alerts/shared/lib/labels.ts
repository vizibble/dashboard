import type { AlertLimitOperator } from '@vizibble/shared/alerts';

export { alertCondition } from '@vizibble/shared/alerts';

import type { AlertCalculation, AlertFrequency } from '@/app/pages/alerts/shared/types';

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
