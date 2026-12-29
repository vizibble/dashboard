/**
 * The entries a new organisation's lists start with, by built-in key. They are saved as its own entries,
 * so it can rename or delete them like any other.
 */
export const defaultOptions: Record<string, string[]> = {
  stop_reason: [
    'Power cut',
    'Breakdown',
    'No material',
    'No operator',
    'Setup / changeover',
    'Quality issue',
    'Planned maintenance',
    'Other',
  ],
  reject_reason: ['Damaged', 'Wrong size', 'Surface defect', 'Material defect', 'Setup piece', 'Other'],
};
