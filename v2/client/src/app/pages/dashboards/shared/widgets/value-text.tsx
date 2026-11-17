import { ArrowDownRightIcon, ArrowUpRightIcon, MinusIcon } from '@phosphor-icons/react';

import { cn } from '@/app/shared/utils/cn';

/**
 * Sizes scale with the widget's width (`cqi`), so a value fills a wide card and still fits a
 * narrow one. The nearest ancestor needs `@container` for this; without one it falls back to the viewport.
 */
const SIZES = {
  xl: 'text-[clamp(1.75rem,17cqi,3.5rem)]',
  lg: 'text-[clamp(1.5rem,12cqi,2.5rem)]',
  md: 'text-[clamp(1.125rem,8cqi,1.75rem)]',
} as const;

type ValueTextProps = {
  text: string;
  unit: string | null;
  color?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
};

/** A reading in large type with its unit set smaller and quieter beside it. */
export function ValueText({ text, unit, color, size = 'xl', className }: ValueTextProps) {
  return (
    <p
      className={cn(
        'text-foreground flex min-w-0 items-baseline gap-1 leading-none font-semibold tracking-tight tabular-nums',
        SIZES[size],
        className,
      )}
      style={color ? { color } : undefined}
    >
      <span className="truncate">{text}</span>
      {unit && <span className="text-muted-foreground shrink-0 text-[0.42em] font-medium">{unit}</span>}
    </p>
  );
}

type DeltaBadgeProps = {
  delta: number;
  /** The change, already formatted without its sign. */
  label: string;
  className?: string;
};

const DIRECTIONS = {
  up: {
    Icon: ArrowUpRightIcon,
    label: 'Up',
    className: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
  },
  down: {
    Icon: ArrowDownRightIcon,
    label: 'Down',
    className: 'bg-amber-500/12 text-amber-700 dark:text-amber-400',
  },
  flat: { Icon: MinusIcon, label: 'No change', className: 'bg-muted text-muted-foreground' },
} as const;

function directionOf(delta: number): keyof typeof DIRECTIONS {
  if (delta > 0) {
    return 'up';
  }

  return delta < 0 ? 'down' : 'flat';
}

/** Change as a tinted pill. Direction is shown by the arrow too, so colour is never the only cue. */
export function DeltaBadge({ delta, label, className }: DeltaBadgeProps) {
  const direction = DIRECTIONS[directionOf(delta)];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium tabular-nums',
        direction.className,
        className,
      )}
    >
      <direction.Icon size={12} weight="bold" aria-hidden="true" />
      <span className="sr-only">{direction.label}</span>
      {label}
    </span>
  );
}
