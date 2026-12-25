import tokens from '../../../theme';

/** Raw colours for props that cannot take class names (icons, spinners, refresh controls). */
export const colors = {
  brand: tokens.brand[500],
  brandDark: tokens.brand[700],
  ink: tokens.ink,
  muted: '#64748b',
  placeholder: '#94a3b8',
  mist: tokens.mist,
  card: '#ffffff',
  critical: '#e11d48',
  warning: '#d97706',
  healthy: '#059669',
} as const;
