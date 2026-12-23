// Models are unreliable at adding +05:30, so the assistant converts times before the model sees them.

const ISO_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})/g;

/** ISO 8601 in the given timezone, to the minute: 2026-01-01T15:30+05:30. */
function toLocalIso(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'longOffset',
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );

  const offset = parts.timeZoneName?.replace('GMT', '') || '+00:00';

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}${offset}`;
}

/** Rewrites every timestamp anywhere in a tool result into local time. */
export function localiseTimes(value: unknown, timeZone: string): unknown {
  if (value === undefined || value === null) {
    return value;
  }

  return JSON.parse(
    JSON.stringify(value).replace(ISO_TIME, (time) => toLocalIso(new Date(time), timeZone)),
  ) as unknown;
}

/** For text a person reads, such as the change waiting for approval: 1 Jan, 3:30 pm. */
export function readableTimes(text: string, timeZone: string) {
  const format = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return text.replace(ISO_TIME, (time) => format.format(new Date(time)));
}

export const nowLine = (timeZone: string) => `[Now: ${toLocalIso(new Date(), timeZone)}]`;
