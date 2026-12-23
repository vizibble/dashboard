import { DayStrip } from '@/app/pages/job-cards/components/day-strip';
import { DeviceStateLabel } from '@/app/pages/job-cards/components/device-state-label';
import { JobCount, JobFill } from '@/app/pages/job-cards/components/job-progress';
import type { DeviceAction, DeviceNow } from '@/app/pages/job-cards/shared/lib/device-now';
import { Button } from '@/app/shared/components/ui/button';

const ACTION_LABELS: Partial<Record<DeviceAction, string>> = {
  start: 'Start job',
  why: 'Add stop reason',
  end: 'End job',
  rejects: 'Add rejection',
};

/** One device on the wall: its state, its job, how far it is, and the one thing to do next. */
export function DeviceTile({
  name,
  device,
  canEdit,
  onOpen,
  onAction,
}: {
  name: string;
  device: DeviceNow;
  canEdit: boolean;
  onOpen: () => void;
  onAction: (action: DeviceAction) => void;
}) {
  const { job, title, subtitle, activity, next, needsAction, forgotten } = device;

  // Nothing to do and nothing being made: stays in its place on the wall, but recedes.
  const quiet = !job && !needsAction;

  return (
    <li
      className={`relative flex min-h-60 flex-col overflow-hidden rounded-2xl ${quiet ? 'bg-card/45' : 'bg-card'}`}
    >
      <JobFill device={device} />

      <div className="relative flex flex-1 flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-semibold">
            {/* The whole tile opens the device; the action button sits above this. */}
            <button
              type="button"
              onClick={onOpen}
              className="focus-visible:after:ring-ring cursor-pointer outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset"
            >
              {name}
            </button>
          </h2>
          <DeviceStateLabel state={device.state} stateFor={device.stateFor} />
        </div>

        {job ? (
          <>
            <JobCount device={device} />
            <div className="min-w-0">
              <p className="truncate font-medium">{title ?? 'No details set'}</p>
              {subtitle != null && <p className="text-muted-foreground truncate text-sm">{subtitle}</p>}
              {forgotten && <p className="text-tint-amber-foreground text-sm">Job open over a day</p>}
            </div>
          </>
        ) : (
          <p className={needsAction ? 'font-medium' : 'text-muted-foreground'}>
            {needsAction ? 'Running without a job' : 'No job'}
          </p>
        )}

        {canEdit && next && (
          <Button
            variant={needsAction ? 'default' : 'outline'}
            className="border-border relative z-10 mt-auto h-11 w-full"
            onClick={() => onAction(next)}
          >
            {ACTION_LABELS[next]}
          </Button>
        )}
      </div>

      {activity?.has_rule && <DayStrip activity={activity} />}
    </li>
  );
}
