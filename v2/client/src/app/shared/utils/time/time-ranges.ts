import type { TimeRange } from '@vizibble/shared/dashboards';

export const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  '1h': 'Last hour',
  '6h': 'Last 6 hours',
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  today: 'Today',
  yesterday: 'Yesterday',
  this_week: 'This week',
  this_month: 'This month',
  current_shift: 'Current shift',
  previous_shift: 'Previous shift',
  custom: 'Custom date range',
};
