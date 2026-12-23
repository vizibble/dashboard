import type { Activity } from '@vizibble/shared/activity';
import type { JobCard } from '@vizibble/shared/job-cards';

import { MACHINE_STATES, NO_STATE } from '@/app/pages/job-cards/components/machine-status';
import { useMachine } from '@/app/pages/job-cards/shared/hooks/use-machine';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import { Indicator } from '@/app/shared/components/layout/page-header';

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

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={chosen || undefined}
        className={`hover:bg-muted/50 focus-visible:ring-ring grid w-full gap-1 border-l-4 p-3 text-left focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset ${active ? 'lg:border-l-primary lg:bg-primary/10 border-l-transparent' : 'border-l-transparent'}`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold">{deviceName}</span>
          <span className="shrink-0">
            <Indicator tone={light.tone}>{light.label}</Indicator>
          </span>
        </span>
        <span className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
          <span className="truncate">{job ? (item ?? 'Job running') : 'No job'}</span>
          {job && made !== null && (
            <span className="shrink-0 tabular-nums">
              <span className="text-foreground text-sm font-semibold">{formatCount(made)}</span>
              {target > 0 ? ` of ${formatCount(target)}` : ' made'}
            </span>
          )}
        </span>
        {job && made !== null && target > 0 && (
          <span aria-hidden="true" className="bg-muted block h-1.5 overflow-hidden rounded-full">
            <span
              className="bg-primary block h-full rounded-full"
              style={{ width: `${Math.min(100, (made / target) * 100)}%` }}
            />
          </span>
        )}
        {forgotten && <span className="text-xs text-amber-700 dark:text-amber-400">Job open over a day</span>}
      </button>
    </li>
  );
}
