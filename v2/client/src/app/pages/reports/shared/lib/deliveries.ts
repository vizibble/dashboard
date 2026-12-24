import type { ReportSummary } from '@/app/pages/reports/shared/types';

const DAY_MS = 24 * 60 * 60 * 1000;

type Schedule = Pick<ReportSummary, 'enabled' | 'frequency' | 'send_time' | 'weekdays' | 'day_of_month'>;

function sendsOn(report: Schedule, date: Date) {
  switch (report.frequency) {
    case 'daily':
      return true;
    case 'weekly':
      return report.weekdays.includes(date.getUTCDay());
    case 'monthly':
      return date.getUTCDate() === (report.day_of_month ?? 1);
  }
}

/**
 * The next seven days in the organisation's timezone, each with the reports it sends, earliest
 * first. Dates are UTC midnights that stand for a calendar day. Times already past today are left out.
 */
export function weekOfDeliveries<T extends Schedule>(reports: T[], timezone: string, now: Date) {
  // Swedish formatting is ISO-like: "2026-12-23 16:58".
  const [today = '', clock = ''] = new Intl.DateTimeFormat('sv-SE', {
    timeZone: timezone,
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(now)
    .split(' ');

  const start = new Date(`${today}T00:00:00Z`).getTime();

  return Array.from({ length: 7 }, (_, day) => {
    const date = new Date(start + day * DAY_MS);

    return {
      date,
      reports: reports
        .filter((report) => report.enabled && sendsOn(report, date) && (day > 0 || report.send_time > clock))
        .sort((a, b) => a.send_time.localeCompare(b.send_time)),
    };
  });
}
