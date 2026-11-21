import type {
  ReportBlockType,
  ReportChartType,
  ReportFrequency,
  ReportPeriod,
  ReportRunStatus,
  ReportRunTrigger,
} from '@vizibble/shared/reports';

import type { ReportRun, ReportSummary } from '@/app/pages/reports/shared/types';

export const FREQUENCY_LABELS: Record<ReportFrequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export const PERIOD_LABELS: Record<ReportPeriod, string> = {
  yesterday: 'Yesterday',
  last_7_days: 'Last 7 days',
  previous_week: 'Previous week',
  last_30_days: 'Last 30 days',
  previous_month: 'Previous month',
  month_to_date: 'Month to date',
};

export const CHART_TYPE_LABELS: Record<ReportChartType, string> = { line: 'Line', area: 'Area', bar: 'Bar' };

/** Sunday first, matching the cron weekday numbers the server uses. */
export const WEEKDAYS = [
  { value: 0, short: 'Sun', long: 'Sunday' },
  { value: 1, short: 'Mon', long: 'Monday' },
  { value: 2, short: 'Tue', long: 'Tuesday' },
  { value: 3, short: 'Wed', long: 'Wednesday' },
  { value: 4, short: 'Thu', long: 'Thursday' },
  { value: 5, short: 'Fri', long: 'Friday' },
  { value: 6, short: 'Sat', long: 'Saturday' },
] as const;

/** Monday-first order for the weekday picker. */
export const WEEKDAY_PICKER_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export const BLOCK_LABELS: Record<ReportBlockType, { label: string; description: string }> = {
  heading: { label: 'Heading', description: 'Section title' },
  text: { label: 'Text', description: 'Formatted paragraphs and lists' },
  kpi: { label: 'Key numbers', description: 'Up to four headline figures' },
  chart: { label: 'Chart', description: 'Line, area or bar over the period' },
  table: { label: 'Table', description: 'One row per device' },
  device_status: { label: 'Device status', description: 'Counts of online and offline devices' },
  button: { label: 'Button', description: 'Link to a dashboard or page' },
  divider: { label: 'Divider', description: 'A line between sections' },
  spacer: { label: 'Spacer', description: 'Empty space' },
};

export const RUN_STATUS: Record<
  ReportRunStatus,
  { label: string; tone: 'green' | 'red' | 'gray' | 'blue' | 'orange' }
> = {
  queued: { label: 'Queued', tone: 'blue' },
  rendering: { label: 'Preparing', tone: 'blue' },
  sending: { label: 'Sending', tone: 'blue' },
  sent: { label: 'Sent', tone: 'green' },
  failed: { label: 'Failed', tone: 'red' },
  skipped: { label: 'Skipped', tone: 'gray' },
};

export const RUN_TRIGGER_LABELS: Record<ReportRunTrigger, string> = {
  scheduled: 'Scheduled',
  manual: 'Sent manually',
  test: 'Test',
};

const ACTIVE_RUN_STATUSES: readonly ReportRunStatus[] = ['queued', 'rendering', 'sending'];

/** Whether a report run is still in progress. */
export function isRunActive(run: Pick<ReportRun, 'status'>) {
  return ACTIVE_RUN_STATUSES.includes(run.status);
}

function ordinal(day: number) {
  const teens = day % 100 >= 11 && day % 100 <= 13;

  const suffix = teens ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[day % 10];

  return `${day}${suffix ?? 'th'}`;
}

function weekdayList(weekdays: readonly number[]) {
  const sorted = WEEKDAY_PICKER_ORDER.filter((day) => weekdays.includes(day));

  if (sorted.length === 7) {
    return 'every day';
  }
  if (sorted.length === 5 && sorted.every((day) => day >= 1 && day <= 5)) {
    return 'weekdays';
  }

  return sorted.map((day) => WEEKDAYS[day].short).join(', ');
}

/** "Weekly on Mon, Thu at 08:30" */
export function describeSchedule(
  schedule: Pick<ReportSummary, 'frequency' | 'send_time' | 'weekdays' | 'day_of_month'>,
) {
  switch (schedule.frequency) {
    case 'daily':
      return `Daily at ${schedule.send_time}`;
    case 'weekly':
      return `Weekly on ${weekdayList(schedule.weekdays)} at ${schedule.send_time}`;
    case 'monthly':
      return `Monthly on the ${ordinal(schedule.day_of_month ?? 1)} at ${schedule.send_time}`;
  }
}

/** "Thu 19 Nov, 08:30" in the report's own timezone. */
export function formatInTimezone(value: Date, timezone: string) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(value);
}
