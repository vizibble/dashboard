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

const TIME_RANGE_LABELS: Record<string, string> = {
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
  custom: 'Custom range',
};

export function timeRangeLabel(range: string) {
  return TIME_RANGE_LABELS[range] ?? range;
}

export function initials(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);

  const first = parts[0] ?? '';

  const last = parts.length > 1 ? (parts.at(-1) ?? '') : '';

  return (last ? `${first.charAt(0)}${last.charAt(0)}` : first.slice(0, 2) || '?').toUpperCase();
}
