import type { Job } from '@vizibble/shared/jobs';

import { type DetectedStop, Timeline } from '@/app/pages/activity/shared/components/timeline';
import { DeviceStateLabel } from '@/app/pages/jobs/components/device-state-label';
import { JobCount, JobFill } from '@/app/pages/jobs/components/job-progress';
import type { DeviceAction, DeviceNow } from '@/app/pages/jobs/shared/lib/device-now';
import { formatCount, isLate, jobTitle } from '@/app/pages/jobs/shared/lib/job';
import { isEntered, isFilled } from '@/app/pages/jobs/shared/lib/job-fields';
import { PageMenu } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/app/shared/components/ui/dialog';
import { formatDateTime, formatWhen } from '@/app/shared/utils/time/format-date';

const ROW = 'flex min-h-12 w-full items-center justify-between gap-4 py-2 text-left';

/** Everything about one device: today's running and stops, the job, its details and its buttons. */
export function DeviceDrawer({
  name,
  device,
  canEdit,
  onAction,
  onStop,
  onBegin,
  onClose,
  isPending,
  timezone,
  now,
}: {
  name: string;
  device: DeviceNow;
  canEdit: boolean;
  onAction: (action: DeviceAction) => void;
  onStop: (stop: DetectedStop) => void;
  /** Starts a planned job or resumes a paused one. */
  onBegin: (job: Job) => void;
  onClose: () => void;
  isPending: boolean;
  timezone: string | undefined;
  now: Date;
}) {
  const { job, run, activity, remaining, rejects, rejected, unexplained, paused, planned } = device;

  const waiting = [...paused, ...planned];

  // Rejects have their own row and filled details come with their source. Without a job there is nothing to
  // fill, only what the device itself sent.
  const fields = device.fields.filter(
    (field) => isEntered(field) && !isFilled(field, device.fields) && (job || field.value !== null),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        // Nothing is typed in here, so a tap outside may close it.
        onInteractOutside={() => undefined}
        // The first control is a stop on the timeline; focusing it would pop its tooltip open.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        className="top-0 right-0 left-auto flex h-dvh max-h-dvh max-w-full translate-0 flex-col gap-0 overflow-hidden rounded-none border-y-0 border-r-0 p-0 outline-none sm:max-w-md sm:rounded-l-2xl"
      >
        <header className="flex flex-wrap items-center gap-2 border-b py-4 pr-14 pl-5">
          <DialogTitle className="min-w-0 truncate leading-snug">{name}</DialogTitle>
          <DeviceStateLabel state={device.state} stateFor={device.stateFor} />
        </header>

        <div className="scrollbar-subtle grid min-h-0 flex-1 content-start gap-6 overflow-y-auto p-5">
          {activity?.has_rule && (
            <section className="grid gap-2">
              <h3 className="text-sm font-medium">Today</h3>
              <Timeline activity={activity} timezone={timezone} onStop={canEdit ? onStop : undefined} />
              {canEdit && unexplained && (
                <Button variant="outline" className="h-11" onClick={() => onStop(unexplained)}>
                  Add stop reason
                </Button>
              )}
            </section>
          )}

          {run ? (
            <section className="grid gap-2">
              <h3 className="text-sm font-medium">Job</h3>
              <div className="bg-muted relative overflow-hidden rounded-2xl p-4">
                <JobFill device={device} />
                <JobCount device={device} />
              </div>
              <p className="text-muted-foreground flex flex-wrap justify-between gap-2 text-sm">
                <span>Started {formatDateTime(run.started_at)}</span>
                {remaining !== null && <span>{formatCount(remaining)} left</span>}
              </p>
              {device.forgotten && (
                <p className="text-sm text-amber-700 dark:text-amber-400">Job open over a day</p>
              )}
            </section>
          ) : (
            <p className="text-muted-foreground">No job on this device</p>
          )}

          <div className="divide-y empty:hidden">
            {fields.map((field) => {
              const content = (
                <>
                  <span className="text-muted-foreground text-sm">{field.label}</span>
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className={`truncate ${field.value === null ? 'text-muted-foreground' : 'font-medium'}`}
                    >
                      {typeof field.value === 'number'
                        ? formatCount(field.value)
                        : (field.value ?? 'Not set')}
                    </span>
                    {canEdit && job && <span className="text-accent-foreground text-sm">Change</span>}
                  </span>
                </>
              );

              return canEdit && job ? (
                <button
                  key={field.id}
                  type="button"
                  onClick={() => onAction('edit')}
                  className={`${ROW} hover:bg-muted/50 focus-visible:ring-ring cursor-pointer rounded-sm focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset`}
                >
                  {content}
                </button>
              ) : (
                <div key={field.id} className={ROW}>
                  {content}
                </div>
              );
            })}
            {job && rejects && (
              <div className={ROW}>
                <span className="text-muted-foreground text-sm">Rejected</span>
                <span className="font-medium tabular-nums">{formatCount(rejected)}</span>
              </div>
            )}
          </div>

          {waiting.length > 0 && (
            <section className="grid gap-2">
              <h3 className="text-sm font-medium">Next</h3>
              <ul className="divide-y">
                {waiting.map((item) => (
                  <li key={item.id} className={ROW}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{jobTitle(item)}</span>
                      <span className="text-muted-foreground block text-sm">
                        {item.status === 'paused' || !item.planned_start
                          ? 'Paused'
                          : formatWhen(item.planned_start, timezone, now)}
                        {isLate(item, now) && <span className="text-destructive font-medium"> Late</span>}
                      </span>
                    </span>
                    {canEdit && (
                      <Button variant="outline" disabled={isPending} onClick={() => onBegin(item)}>
                        {item.status === 'paused' ? 'Resume' : 'Start'}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {canEdit && (
          <footer className="flex flex-wrap items-center gap-2 border-t p-4">
            {job ? (
              <>
                {rejects && (
                  <Button
                    variant="outline"
                    className="border-border h-14 flex-1 rounded-lg"
                    onClick={() => onAction('rejects')}
                  >
                    Add rejection
                  </Button>
                )}
                <Button
                  className="h-14 flex-1 rounded-lg"
                  disabled={isPending}
                  onClick={() => onAction('end')}
                >
                  End job
                </Button>
                <PageMenu
                  label="More"
                  items={[
                    { label: 'Edit job', onSelect: () => onAction('edit') },
                    { label: 'Pause job', onSelect: () => onAction('pause') },
                    { label: 'Move to another device', onSelect: () => onAction('move') },
                  ]}
                />
              </>
            ) : (
              <Button className="h-14 w-full rounded-lg text-base" onClick={() => onAction('new')}>
                New job
              </Button>
            )}
          </footer>
        )}
      </DialogContent>
    </Dialog>
  );
}
