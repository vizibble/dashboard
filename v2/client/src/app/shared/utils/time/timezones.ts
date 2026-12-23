import { getTimeZones } from '@vvo/tzdb';

type TimezoneOption = {
  /** IANA name stored in settings, e.g. "Asia/Kolkata". */
  value: string;
  /** Every IANA name with this exact clock, so older saved names still match. */
  aliases: string[];
  /** "UTC+05:30" */
  offset: string;
  /** "India Time" */
  name: string;
  /** "Kolkata, Mumbai, Delhi" */
  cities: string;
  /** Text the search box matches against. */
  keywords: string[];
};

function formatOffset(minutes: number) {
  const sign = minutes < 0 ? '−' : '+';

  const absolute = Math.abs(minutes);

  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');

  const rest = String(absolute % 60).padStart(2, '0');

  return `UTC${sign}${hours}:${rest}`;
}

/**
 * Timezones grouped by country and clock (tzdb), sorted by their current offset, with
 * daylight saving already applied. Built once per page load.
 */
export function timezoneOptions(): TimezoneOption[] {
  return getTimeZones({ includeUtc: true }).map((zone) => {
    const offset = formatOffset(zone.currentTimeOffsetInMinutes);

    return {
      value: zone.name,
      aliases: zone.group,
      offset,
      name: zone.alternativeName,
      cities: zone.mainCities.join(', '),
      keywords: [
        zone.name,
        ...zone.group,
        zone.alternativeName,
        zone.countryName,
        offset,
        ...zone.mainCities,
      ],
    };
  });
}

/** The option for a saved IANA name, including names tzdb groups under another zone. */
export function findTimezone(options: TimezoneOption[], value: string) {
  return options.find((option) => option.value === value || option.aliases.includes(value));
}

/** The current wall-clock time in a timezone, e.g. "2:05 pm". */
export function currentTimeIn(timezone: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: 'numeric',
      minute: '2-digit',
      hourCycle: 'h12',
    }).format(new Date());
  } catch {
    return '';
  }
}

/** The device's IANA timezone, e.g. "Asia/Kolkata"; undefined if the browser can't tell. */
export function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
