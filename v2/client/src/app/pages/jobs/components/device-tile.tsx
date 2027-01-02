import { DayStrip } from '@/app/pages/jobs/components/day-strip';
import { DeviceStateLabel } from '@/app/pages/jobs/components/device-state-label';
import { JobCount, JobFill } from '@/app/pages/jobs/components/job-progress';
import type { DeviceAction, DeviceNow } from '@/app/pages/jobs/shared/lib/device-now';
import { isLate, jobTitle } from '@/app/pages/jobs/shared/lib/job';
import { Button } from '@/app/shared/components/ui/button';
import { formatWhen } from '@/app/shared/utils/time/format-date';

/** What the button for the next job says. */
export function beginLabel({ upcoming }: DeviceNow) {
  if (!upcoming) {
    return 'Start job';
  }

  return `${upcoming.status === 'paused' ? 'Resume' : 'Start'} ${jobTitle(upcoming)}`;
}

/** One device on the wall: its state, its job, how far it is, what comes next and the one thing to do. */
export function DeviceTile({
  name,
  device,
  canEdit,
  isPending,
  timezone,
  now,
  onOpen,
  onAction,
}: {
  name: string;
  device: DeviceNow;
  canEdit: boolean;
  isPending: boolean;
  timezone: string | undefined;
  now: Date;
  onOpen: () => void;
  onAction: (action: DeviceAction) => void;
}) {
  const { job, title, subtitle, activity, next, needsAction, forgotten, planned, paused, unassigned } =
    device;

  // Nothing to do and nothing being made: stays in its place on the wall, but recedes.
  const quiet = !job && !needsAction;

  const plan = planned[0];

  const labels: Partial<Record<DeviceAction, string>> = {
    new: 'Start job',
    begin: beginLabel(device),
    edit: 'Edit job',
    why: 'Add stop reason',
    end: 'End job',
    rejects: 'Add rejection',
  };

  let status = 'No job';

  if (unassigned) {
    status = 'Unassigned';
  } else if (paused.length > 0) {
    status = 'Paused';
  }

  return (
    <li
      className={`relative flex min-h-60 flex-col overflow-hidden rounded-2xl ${quiet ? 'bg-card/45' : 'bg-card'}`}
    >
      <JobFill device={device} />

      <div className="relative flex flex-1 flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="min-w-0 truncate font-semibold">
            {/* The whole tile opens the device; the action button sits above this. */}
            <button
              type="button"
              onClick={onOpen}
              className="focus-visible:after:ring-ring cursor-pointer outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset"
            >
              {name}
            </button>
          </h3>
          <DeviceStateLabel state={device.state} stateFor={device.stateFor} />
        </div>

        {job ? (
          <>
            <JobCount device={device} />
            <div className="min-w-0">
              <p className="truncate font-medium">{title}</p>
              {subtitle && <p className="text-muted-foreground truncate text-sm">{subtitle}</p>}
              {forgotten && <p className="text-tint-amber-foreground text-sm">Job open over a day</p>}
            </div>
          </>
        ) : (
          <p className={needsAction ? 'font-medium' : 'text-muted-foreground'}>{status}</p>
        )}

        <div className="mt-auto grid gap-2">
          {plan?.planned_start && (
            <p className="text-muted-foreground truncate text-sm">
              Next: <span className="text-foreground font-medium">{jobTitle(plan)}</span>,{' '}
              {formatWhen(plan.planned_start, timezone, now)}
              {isLate(plan, now) && <span className="text-destructive font-medium"> Late</span>}
            </p>
          )}
          {canEdit && (
            <Button
              variant={needsAction ? 'default' : 'outline'}
              className="border-border relative z-10 h-auto min-h-11 w-full whitespace-normal"
              disabled={isPending}
              onClick={() => onAction(next)}
            >
              {labels[next]}
            </Button>
          )}
          {canEdit && next === 'begin' && (
            <Button
              variant="link"
              className="relative z-10 h-9 pointer-coarse:h-11"
              onClick={() => onAction('new')}
            >
              New job
            </Button>
          )}
        </div>
      </div>

      {activity?.has_rule && <DayStrip activity={activity} />}
    </li>
  );
}
