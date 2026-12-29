/** "just now", "5 min ago", "3 h ago", "2 d ago", then a date. */
export function timeAgo(date: Date | null | undefined) {
  if (!date) {
    return 'Never';
  }

  const seconds = Math.round((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) {
    return 'Just now';
  }
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)} min ago`;
  }
  if (seconds < 86_400) {
    return `${Math.floor(seconds / 3600)} h ago`;
  }
  if (seconds < 7 * 86_400) {
    return `${Math.floor(seconds / 86_400)} d ago`;
  }

  return date.toLocaleDateString();
}

export function initials(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);

  const first = parts[0] ?? '';

  const last = parts.length > 1 ? (parts.at(-1) ?? '') : '';

  return (last ? `${first.charAt(0)}${last.charAt(0)}` : first.slice(0, 2) || '?').toUpperCase();
}

export const formatClock = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** "3:40 PM" today, otherwise "29 Dec, 3:40 PM". */
export function formatDateTime(date: Date) {
  return date.toDateString() === new Date().toDateString()
    ? formatClock(date)
    : date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

/** Within the last five minutes: live enough that the time is not worth showing. */
export const isRecent = (date: Date) => Date.now() - date.getTime() < 5 * 60_000;
