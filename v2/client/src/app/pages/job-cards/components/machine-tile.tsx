import { DayStrip } from '@/app/pages/job-cards/components/day-strip';
import { JobCount, JobFill } from '@/app/pages/job-cards/components/job-progress';
import { MachineStatus } from '@/app/pages/job-cards/components/machine-status';
import type { MachineAction, MachineNow } from '@/app/pages/job-cards/shared/lib/machine';
import { Button } from '@/app/shared/components/ui/button';

const ACTION_LABELS: Partial<Record<MachineAction, string>> = {
  start: 'Start job',
  why: 'Add stop reason',
  end: 'End job',
  rejects: 'Add rejection',
};

/** One machine on the wall: its state, its job, how far it is, and the one thing to do next. */
export function MachineTile({
  name,
  machine,
  canEdit,
  onOpen,
  onAction,
}: {
  name: string;
  machine: MachineNow;
  canEdit: boolean;
  onOpen: () => void;
  onAction: (action: MachineAction) => void;
}) {
  const { job, item, operator, activity, next, needsAction, forgotten } = machine;

  // Nothing to do and nothing being made: stays in its place on the wall, but recedes.
  const quiet = !job && !needsAction;

  return (
    <li
      className={`relative flex min-h-60 flex-col overflow-hidden rounded-2xl ${quiet ? 'bg-card/45' : 'bg-card'}`}
    >
      <JobFill machine={machine} />

      <div className="relative flex flex-1 flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 truncate font-semibold">
            {/* The whole tile opens the machine; the action button sits above this. */}
            <button
              type="button"
              onClick={onOpen}
              className="focus-visible:after:ring-ring cursor-pointer outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-inset"
            >
              {name}
            </button>
          </h2>
          <MachineStatus state={machine.state} stateFor={machine.stateFor} />
        </div>

        {job ? (
          <>
            <JobCount machine={machine} />
            <div className="min-w-0">
              <p className="truncate font-medium">{item ?? 'No item set'}</p>
              {operator !== undefined && <p className="text-muted-foreground truncate text-sm">{operator}</p>}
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
