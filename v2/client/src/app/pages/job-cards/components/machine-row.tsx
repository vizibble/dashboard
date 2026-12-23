import type { Activity } from '@vizibble/shared/activity';
import type { JobCard } from '@vizibble/shared/job-cards';

import { MACHINE_STATES, NO_STATE } from '@/app/pages/job-cards/components/machine-status';
import { useMachine } from '@/app/pages/job-cards/shared/hooks/use-machine';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';

/** One machine in the list: state light, name, what it is making and how far. */
export function MachineRow({
  deviceId,
  deviceName,
  job,
  activity,
  active,
  chosen,
  onOpen,
}: {
  deviceId: string;
  deviceName: string;
  /** The running job, if any. */
  job?: JobCard;
  /** Today's running and stops. */
  activity?: Activity;
  /** Shown in the panel on wide screens. */
  active: boolean;
  /** Picked by the person, not just shown by default. */
  chosen: boolean;
  onOpen: () => void;
}) {
  const { item, state, made, target, forgotten } = useMachine(deviceId, job, activity);

  const light = state ? MACHINE_STATES[state] : NO_STATE;

  const percent = job && target > 0 && made !== null ? Math.floor((made / target) * 100) : null;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={chosen || undefined}
        className={`hover:bg-muted/50 focus-visible:ring-ring flex min-h-16 w-full items-center gap-3 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset ${active ? 'lg:bg-primary/10' : ''}`}
      >
        <span aria-hidden="true" className={`size-3 shrink-0 rounded-full ${light.dot}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{deviceName}</span>
          <span className="text-muted-foreground block truncate text-xs">
            <span className="sr-only">{light.label}. </span>
            {job ? (item ?? 'Job running') : 'No job'}
          </span>
          {forgotten && (
            <span className="block text-xs text-amber-700 dark:text-amber-400">Job open over a day</span>
          )}
        </span>
        {percent !== null && (
          <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCount(percent)}%</span>
        )}
      </button>
    </li>
  );
}
