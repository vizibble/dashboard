const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Unambiguous short date, e.g. "22 Oct 2026". */
export function formatDate(value: Date | string): string {
  return dateFormatter.format(new Date(value));
}
