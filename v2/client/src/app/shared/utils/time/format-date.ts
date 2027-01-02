const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Unambiguous short date, e.g. "22 Oct 2026". */
export function formatDate(value: Date | string): string {
  return dateFormatter.format(new Date(value));
}

/** Time of day, with the date unless `withDate` is false, in the given timezone. */
export function formatTimestamp(value: Date, timezone: string | undefined, withDate = true) {
  const options: Intl.DateTimeFormatOptions = {
    timeZone: timezone,
    hour: 'numeric',
    minute: '2-digit',
    hourCycle: 'h12',
  };

  if (withDate) {
    options.day = 'numeric';
    options.month = 'short';
  }

  return new Intl.DateTimeFormat(undefined, options).format(value);
}

/** A time of day, with its date unless that is today: "2:05 pm" or "22 Oct, 2:05 pm". */
export function formatWhen(value: Date, timezone: string | undefined, now: Date) {
  const day = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: timezone });

  return formatTimestamp(value, timezone, day(value) !== day(now));
}

/** Relative time such as "5 minutes ago", or "Never" when there is no value. */
export function formatRelative(value: Date | null) {
  if (!value) {
    return 'Never';
  }
  const seconds = Math.round((Date.now() - value.getTime()) / 1000);

  const format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  if (Math.abs(seconds) < 60) {
    return format.format(-seconds, 'second');
  }
  if (Math.abs(seconds) < 3600) {
    return format.format(-Math.round(seconds / 60), 'minute');
  }
  if (Math.abs(seconds) < 86_400) {
    return format.format(-Math.round(seconds / 3600), 'hour');
  }

  return format.format(-Math.round(seconds / 86_400), 'day');
}

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h12',
});

/** Day and 12-hour time, e.g. "22 Oct, 2:05 pm". */
export function formatDateTime(value: Date | string): string {
  return dateTimeFormatter.format(new Date(value));
}

const decimalFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** A reading with at most two decimals. */
export function formatDecimal(value: number): string {
  return decimalFormatter.format(value);
}
