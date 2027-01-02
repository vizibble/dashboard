import type { DeviceContext } from '@vizibble/shared/context';
import type { Job, JobRun, UpdateJobRunInput } from '@vizibble/shared/jobs';
import type { PickList } from '@vizibble/shared/lists';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { JobRecord } from '@/app/pages/jobs/components/job-record';
import { KeyFields } from '@/app/pages/jobs/components/key-fields';
import { MissingFields } from '@/app/pages/jobs/components/missing-fields';
import { type Moment, StartField } from '@/app/pages/jobs/components/start-field';
import type { useJobActions } from '@/app/pages/jobs/shared/hooks/use-job-actions';
import { useJobMutations } from '@/app/pages/jobs/shared/hooks/use-job-mutations';
import { useFetchDeviceContext } from '@/app/pages/jobs/shared/hooks/use-job-queries';
import { jobTitle, overlapping, type Stretch } from '@/app/pages/jobs/shared/lib/job';
import { isEntered, keyErrors, takesRejects } from '@/app/pages/jobs/shared/lib/job-fields';
import { entered, initialValues } from '@/app/pages/jobs/shared/lib/job-form';
import { useFetchPickLists } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { toast, toastError } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { formatWhen } from '@/app/shared/utils/time/format-date';

/** What a form opens on: a device for a new job, or a job and the run of it that was chosen. */
export type JobTarget = {
  deviceId: string;
  deviceName: string;
  job?: Job;
  run?: JobRun;
  /** Suggested times of a new job. */
  from?: Date | null;
  to?: Date | null;
};

type JobDialogProps = {
  target: JobTarget;
  /** The last job on the device, which a new one starts from. */
  last?: Job;
  /** Likely starts of a new job. */
  moments: Moment[];
  stretches: Stretch[];
  actions: ReturnType<typeof useJobActions>;
  timezone: string | undefined;
  now: Date;
  onClose: () => void;
};

const TITLES = { new: 'New job', planned: 'Planned job', running: 'Edit job', past: 'Edit job' };

export function JobDialog(props: JobDialogProps) {
  const { organisation } = useOrganisationContext();

  const { target, onClose } = props;

  const context = useFetchDeviceContext(organisation.id, target.deviceId);

  const lists = useFetchPickLists(organisation.id);

  const kind = kindOf(target);

  return (
    <Dialog open onOpenChange={(open) => !open && !props.actions.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{target.job ? jobTitle(target.run ?? target.job) : TITLES.new}</DialogTitle>
          <DialogDescription>
            {target.deviceName}
            {target.job && `, ${TITLES[kind].toLowerCase()}`}
          </DialogDescription>
        </DialogHeader>
        {context.data && lists.data ? (
          <JobForm {...props} kind={kind} context={context.data} lists={lists.data} />
        ) : context.isError || lists.isError ? (
          <div className="flex items-center justify-between gap-2">
            <p className="text-destructive text-sm">Couldn&apos;t load the form.</p>
            <Button variant="outline" onClick={() => void Promise.all([context.refetch(), lists.refetch()])}>
              Try again
            </Button>
          </div>
        ) : (
          <Spinner className="mx-auto" />
        )}
      </DialogContent>
    </Dialog>
  );
}

function kindOf({ job, run }: JobTarget) {
  if (!job) {
    return 'new';
  }
  if (!run) {
    return 'planned';
  }

  return run.ended_at ? 'past' : 'running';
}

function JobForm({
  target: { deviceId, deviceName, job, run, from, to },
  last,
  moments,
  stretches,
  actions,
  timezone,
  now,
  onClose,
  kind,
  context,
  lists,
}: JobDialogProps & { kind: ReturnType<typeof kindOf>; context: DeviceContext; lists: PickList[] }) {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { update, updateRun, remove } = useJobMutations(organisation.id);

  const keys = context.current.filter(isEntered);

  // A new job starts from the last one. What the device's own panel sent since then comes first.
  const sent = context.current.filter((key) => kind === 'new' && key.value !== null);

  const source = (run ?? job ?? last)?.values ?? [];

  const before = initialValues(
    keys,
    [...sent, ...source.filter((value) => !sent.some((key) => key.key === value.key))],
    lists,
  );

  const [values, setValues] = useState(before);

  const initialStart = run?.ended_at ? run.started_at : (job?.planned_start ?? from ?? null);

  const [start, setStart] = useState<Date | null>(kind === 'running' ? null : initialStart);

  const initialEnd = run ? run.ended_at : (job?.planned_end ?? to ?? null);

  const [end, setEnd] = useState<Date | null>(initialEnd);

  const [choseStart, setChoseStart] = useState(false);

  const [attempted, setAttempted] = useState(false);

  const [failure, setFailure] = useState<string>();

  const [deleting, setDeleting] = useState(false);

  const changed = Object.keys(values).filter((key) => values[key]?.trim() !== before[key]?.trim());

  const starter = keys.find((key) => key.starts_job)?.key ?? '';

  // Filling in what was missing holds for the whole job; replacing something happens now.
  const assumed =
    kind === 'running' && run && changed.length > 0 && changed.every((key) => !before[key])
      ? run.started_at
      : null;

  const effective = kind === 'running' && !choseStart ? assumed : start;

  const at = effective ?? now;

  const isPlan = kind === 'planned' || (kind === 'new' && at > now);

  // On a running job another item is a new job, unless the whole job is corrected.
  const replaces =
    kind === 'running' && run !== undefined && changed.includes(starter) && at > run.started_at;

  const time = (date: Date) => formatWhen(date, timezone, now);

  const title = (values[starter] ?? '').trim() || 'Job';

  const errors = keyErrors(keys, lists, (key) => values[key] ?? '');

  const clash =
    kind === 'running'
      ? undefined
      : overlapping(
          stretches,
          {
            deviceId,
            from: at,
            to: end,
            planned: isPlan,
            except: job && { job, run, deviceId, from: at, to: end },
          },
          now,
        );

  const problem = (() => {
    if (kind === 'running' && run && at < run.started_at) {
      return `Job started ${time(run.started_at)}`;
    }
    if (kind !== 'new' && kind !== 'planned' && at > now) {
      return 'Time is in the future';
    }
    if (kind === 'planned' && at <= now && at.getTime() !== job?.planned_start?.getTime()) {
      return 'Time is in the past';
    }
    if (end && end <= at) {
      return 'End must be after start';
    }
    if (!isPlan && end && end > now) {
      return 'End is in the future';
    }

    return clash && `Overlaps ${jobTitle(clash.run ?? clash.job)}, ${time(clash.from)}`;
  })();

  const ends = stretches.find((other) => other.deviceId === deviceId && other.run && !other.to);

  const effect = (() => {
    if (problem) {
      return undefined;
    }
    if (replaces && run) {
      return `${jobTitle(run)} ends, ${title} starts ${time(at)}`;
    }
    if (kind === 'running' && run && changed.length > 0) {
      return at.getTime() === run.started_at.getTime()
        ? 'Corrects the entire job'
        : `Applies from ${time(at)}`;
    }
    if (kind === 'new' && !isPlan && !end && ends?.run) {
      return `${jobTitle(ends.run)} ends ${time(at)}`;
    }

    return undefined;
  })();

  const save = async () => {
    setAttempted(true);
    setFailure(undefined);
    if (problem || ((kind === 'new' || replaces) && Object.keys(errors).length > 0)) {
      return;
    }
    const details = entered(values);

    try {
      if (kind === 'new' || replaces) {
        await actions.add([
          {
            device_id: deviceId,
            values: details.filter(({ value }) => value !== null),
            starts_at: effective?.toISOString(),
            ends_at: replaces ? undefined : end?.toISOString(),
          },
        ]);

        return onClose();
      }
      const edits = details.filter(({ key }) => changed.includes(key));

      if (kind === 'planned' && job) {
        await update.mutateAsync({
          id: job.id,
          values: {
            values: edits,
            planned_start:
              start && start.getTime() !== job.planned_start?.getTime() ? start.toISOString() : undefined,
            planned_end: end?.toISOString() ?? null,
          },
        });
      } else if (run) {
        const input: UpdateJobRunInput = { values: edits };

        if (kind === 'running') {
          input.at = at.getTime() === run.started_at.getTime() ? undefined : at.toISOString();
        } else {
          input.started_at = at.getTime() === run.started_at.getTime() ? undefined : at.toISOString();
          input.ended_at = end?.getTime() === run.ended_at?.getTime() ? undefined : end?.toISOString();
        }
        await updateRun.mutateAsync({ id: run.id, values: input });
      }
      toast({ variant: 'success', title: 'Saved' });
      onClose();
    } catch (cause) {
      setFailure(getErrorMessage(cause));
    }
  };

  const act = (work: Promise<boolean>) => void work.then((ok) => ok && onClose());

  const isPending = actions.isPending || update.isPending || updateRun.isPending;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {keys.length === 0 ? (
        <MissingFields deviceId={deviceId} />
      ) : (
        <KeyFields
          idPrefix="job"
          keys={keys}
          valueOf={(key) => values[key] ?? ''}
          onChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
          errors={attempted ? errors : {}}
        />
      )}

      {(kind === 'new' || kind === 'running') && (
        <StartField
          label={kind === 'new' ? 'Start' : 'Applies from'}
          moments={kind === 'new' ? moments : run ? [{ label: 'Job start', at: run.started_at }] : []}
          value={effective}
          onChange={(next) => {
            setChoseStart(true);
            setStart(next);
          }}
          timezone={timezone}
          now={now}
        />
      )}
      {(kind === 'planned' || kind === 'past') && (
        <DateTimeField
          id="job-start"
          label="Start"
          value={at.toISOString()}
          onChange={(next) => next && setStart(new Date(next))}
        />
      )}
      {kind !== 'running' &&
        (end ? (
          <DateTimeField
            id="job-end"
            label="End"
            value={end.toISOString()}
            onChange={(next) => {
              if (next) {
                setEnd(new Date(next));
              } else if (kind !== 'past') {
                setEnd(null);
              }
            }}
          />
        ) : (
          effective && (
            <Button
              variant="link"
              className="justify-self-start px-0"
              onClick={() =>
                setEnd(
                  new Date(
                    isPlan ? at.getTime() + 2 * 3_600_000 : Math.min(now.getTime(), at.getTime() + 3_600_000),
                  ),
                )
              }
            >
              Add end
            </Button>
          )
        ))}

      {run && <JobRecord run={run} canEdit takesRejects={takesRejects(context.current)} />}

      <div className="min-h-5" aria-live="polite">
        {(problem ?? failure) ? (
          <FieldError>{problem ?? failure}</FieldError>
        ) : (
          effect && <p className="text-muted-foreground text-sm">{effect}</p>
        )}
      </div>

      <DialogFooter className="sm:items-center">
        {job && (
          <div className="flex gap-2 max-sm:*:flex-1 sm:mr-auto">
            {kind === 'running' && run && (
              <>
                <Button variant="outline" disabled={isPending} onClick={() => act(actions.end(job, run))}>
                  End job
                </Button>
                <Button
                  variant="outline"
                  disabled={isPending}
                  onClick={() => act(actions.end(job, run, true))}
                >
                  Pause
                </Button>
              </>
            )}
            {(kind === 'planned' || job.status === 'paused') && (
              <Button variant="outline" disabled={isPending} onClick={() => act(actions.start(job))}>
                {kind === 'planned' ? 'Start now' : 'Resume'}
              </Button>
            )}
            {kind !== 'running' && can({ context: ['delete'] }) && (
              <Button variant="ghost" className="text-destructive" onClick={() => setDeleting(true)}>
                Delete
              </Button>
            )}
          </div>
        )}
        <Button variant="ghost" disabled={isPending} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={isPending} disabled={Boolean(problem)}>
          {kind === 'new' ? (isPlan ? 'Plan' : end ? 'Add' : 'Start') : 'Save'}
        </Button>
      </DialogFooter>

      {job && (
        <ConfirmDialog
          open={deleting}
          onClose={() => setDeleting(false)}
          onConfirm={() =>
            remove.mutate(job.id, {
              onSuccess: onClose,
              onError: (cause) => toastError("Couldn't delete the job", cause),
            })
          }
          title={`Delete ${jobTitle(job)} on ${deviceName}?`}
          description={run ? 'Its details and rejections are deleted too.' : ''}
          confirmLabel="Delete"
          destructive
          isPending={remove.isPending}
        />
      )}
    </form>
  );
}
