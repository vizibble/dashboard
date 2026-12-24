import type { Shift } from '@vizibble/shared/organisation';

import { clockAfter, shiftBlocks } from '@/app/pages/shifts-and-lists/shared/lib/shifts';
import { cn } from '@/app/shared/utils/cn';
import { to12Hour } from '@/app/shared/utils/time/clock';

const TINTS = [
  'bg-tint-cyan text-tint-cyan-foreground',
  'bg-tint-amber text-tint-amber-foreground',
  'bg-tint-lilac text-tint-lilac-foreground',
  'bg-tint-green text-tint-green-foreground',
];

const TICKS = [0, 6, 12, 18, 24];

/** The colour of a shift, the same on the timeline and in the list. */
export function shiftTint(index: number) {
  return TINTS[index % TINTS.length];
}

type ShiftTimelineProps = {
  shifts: Shift[];
  dayStart: string;
  /** Just the blocks, for previews. */
  compact?: boolean;
};

/** One production day from its start to the next. Time outside every shift stays hatched. */
export function ShiftTimeline({ shifts, dayStart, compact = false }: ShiftTimelineProps) {
  return (
    <div aria-hidden="true">
      <div
        className={cn(
          'bg-muted relative overflow-hidden bg-[repeating-linear-gradient(135deg,transparent_0_6px,var(--border)_6px_7px)]',
          compact ? 'h-6 rounded-md' : 'h-20 rounded-xl',
        )}
      >
        {shiftBlocks(shifts, dayStart).map((block) => (
          <div
            key={`${block.index}-${block.left}`}
            className={cn(
              'border-card absolute inset-y-0 flex flex-col justify-center overflow-hidden border-x',
              !compact && 'px-3',
              shiftTint(block.index),
            )}
            style={{ left: `${block.left}%`, width: `${block.width}%` }}
          >
            {!compact && (
              <>
                <span className="truncate text-sm font-medium">{shifts[block.index]?.name}</span>
                <span className="truncate text-xs tabular-nums max-sm:hidden">
                  {to12Hour(block.start)} to {to12Hour(block.end)}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
      {!compact && (
        <div className="text-muted-foreground mt-2 flex justify-between text-xs tabular-nums">
          {TICKS.map((hours) => (
            <span key={hours} className={cn(hours % 12 !== 0 && 'max-sm:hidden')}>
              {to12Hour(clockAfter(dayStart, hours))}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
