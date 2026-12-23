import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import type { MachineNow } from '@/app/pages/job-cards/shared/lib/machine';

/** Reached is good news; anything else that needs a person is amber. */
function fillColour({ reached, needsAction }: MachineNow) {
  if (reached) {
    return 'bg-tint-green';
  }

  return needsAction ? 'bg-tint-amber' : 'bg-tint-cyan';
}

/**
 * Fills its (relative) parent from the left as the job nears its target. The numbers are in
 * `JobCount`, so this layer is hidden from screen readers.
 */
export function JobFill({ machine }: { machine: MachineNow }) {
  const { job, made, target, needsAction } = machine;

  // Running with no job: everything made now is unaccounted for, so the whole tile is lit.
  const share = job ? Math.min(1, target > 0 ? (made ?? 0) / target : 0) : Number(needsAction);

  const colour = fillColour(machine);

  return (
    <span aria-hidden="true" className="absolute inset-0">
      {/* A job that has barely begun still has to stand out when it needs a person. */}
      {needsAction && <span className={`absolute inset-0 opacity-45 ${colour}`} />}
      <span
        className={`absolute inset-y-0 left-0 transition-[width] duration-700 motion-reduce:transition-none ${colour}`}
        style={{ width: `${share * 100}%` }}
      />
    </span>
  );
}

/** Made against the target; only the count when there is no target. */
export function JobCount({ machine: { made, target } }: { machine: MachineNow }) {
  return (
    <p className="relative flex flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
      <span className="whitespace-nowrap">
        <span className="text-[2rem] leading-none font-light tracking-tight">
          {made === null ? '–' : formatCount(made)}
        </span>
        <span className="text-muted-foreground"> {target > 0 ? `of ${formatCount(target)}` : 'made'}</span>
      </span>
      {target > 0 && made !== null && (
        <span className="font-medium">{Math.floor((made / target) * 100)}%</span>
      )}
    </p>
  );
}
