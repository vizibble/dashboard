import { CheckCircleIcon, PencilSimpleIcon, PlayIcon, PlusIcon, WarningIcon } from '@phosphor-icons/react';
import type { Activity } from '@vizibble/shared/activity';
import { oeeContextKeys } from '@vizibble/shared/context';
import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { type Field, FieldDialog } from '@/app/pages/job-cards/components/field-dialog';
import { MACHINE_STATES, NO_STATE } from '@/app/pages/job-cards/components/machine-status';
import { useMachine } from '@/app/pages/job-cards/shared/hooks/use-machine';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import { PageMenu } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { formatDateTime } from '@/app/shared/utils/time/format-date';

export type MachineAction = 'start' | 'change' | 'rejects' | 'end' | 'move' | 'why';

/** Order of the built-in details; the organisation's own follow. */
const ORDER = ['item', 'operator', 'target'];

const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length);

/** Rejects have their own box; speed comes with the item. */
const HIDDEN: string[] = [oeeContextKeys.rejected, oeeContextKeys.idealRate, oeeContextKeys.countsPerUnit];

const BOX = 'grid min-h-20 content-center gap-1 rounded-lg border px-3 py-2 text-left';

/** The machine's operator panel: state, output, every job detail, and the job's buttons. */
export function MachinePanel({
  deviceId,
  deviceName,
  job,
  activity,
  canEdit,
  onAction,
  onPause,
}: {
  deviceId: string;
  deviceName: string;
  job?: JobCard;
  activity?: Activity;
  canEdit: boolean;
  onAction: (action: MachineAction, remaining: number | null) => void;
  onPause: (remaining: number | null) => void;
}) {
  const machine = useMachine(deviceId, job, activity);

  const { state, stateFor, made, target, remaining, rejected, unexplained } = machine;

  const [editing, setEditing] = useState<Field>();

  const light = state ? MACHINE_STATES[state] : NO_STATE;

  const takesRejects = machine.fields.some((field) => field.key === oeeContextKeys.rejected);

  const fields = machine.fields
    // Without a job there is nothing to fill, only what the machine itself sent.
    .filter((field) => !HIDDEN.includes(field.key) && (job || field.value !== null))
    .sort((a, b) => rank(a.key) - rank(b.key));

  const act = (action: MachineAction) => () => onAction(action, remaining);

  const change = (field: Field) => () => {
    // A new item is a new job, so it goes through the job form.
    if (field.key === 'item') {
      act('change')();
    } else {
      setEditing(field);
    }
  };

  return (
    <section
      aria-label={deviceName}
      className="bg-card flex flex-col overflow-hidden rounded-lg border lg:max-h-full"
    >
      <header className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 ${light.solid}`}>
        <h2 className="min-w-0 truncate text-lg font-semibold">{deviceName}</h2>
        <p className="text-lg font-semibold">
          {light.label}
          {stateFor && <span className="text-sm font-normal"> for {stateFor}</span>}
        </p>
      </header>

      <div className="scrollbar-subtle grid min-h-0 content-start gap-4 overflow-y-auto p-4">
        {canEdit && unexplained && (
          <Button
            variant="outline"
            className="h-12 rounded-lg border-amber-500 text-amber-700 dark:text-amber-400"
            onClick={act('why')}
          >
            <WarningIcon weight="fill" aria-hidden="true" /> Why did it stop? Add reason
          </Button>
        )}

        {job && (
          <div className="bg-muted/60 grid gap-2 rounded-lg p-4 tabular-nums">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <p>
                <span className="text-5xl font-semibold">{made === null ? '–' : formatCount(made)}</span>
                <span className="text-muted-foreground">
                  {' '}
                  {target > 0 ? `of ${formatCount(target)}` : 'made'}
                </span>
              </p>
              {remaining !== null && made !== null && (
                <p className="text-muted-foreground">{formatCount(remaining)} left</p>
              )}
            </div>
            {target > 0 && made !== null && (
              <p className="text-sm font-medium">{Math.floor((made / target) * 100)}% of target done</p>
            )}
            {target > 0 && (
              <progress
                aria-label="Target progress"
                className="[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-card [&::-webkit-progress-value]:bg-primary h-3 w-full appearance-none overflow-hidden rounded"
                value={Math.min(made ?? 0, target)}
                max={target}
              />
            )}
            <p className="text-muted-foreground text-sm">Job since {formatDateTime(job.started_at)}</p>
            {machine.forgotten && (
              <p className="text-sm text-amber-700 dark:text-amber-400">Open over a day. Still running?</p>
            )}
          </div>
        )}

        {!job && <p className="text-muted-foreground text-center">No job on this machine.</p>}

        <div className="grid grid-cols-2 gap-2 empty:hidden xl:grid-cols-4">
          {fields.map((field) => {
            const content = (
              <>
                <span className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
                  {field.label}
                  {canEdit && job && (
                    <span className="text-primary flex items-center gap-1 font-medium">
                      <PencilSimpleIcon aria-hidden="true" /> Change
                    </span>
                  )}
                </span>
                <span
                  className={`truncate text-xl font-semibold ${field.value === null ? 'text-muted-foreground font-normal' : ''}`}
                >
                  {typeof field.value === 'number' ? formatCount(field.value) : (field.value ?? 'Not set')}
                </span>
              </>
            );

            return canEdit && job ? (
              <button
                key={field.id}
                type="button"
                onClick={change(field)}
                className={`${BOX} hover:border-primary focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none`}
              >
                {content}
              </button>
            ) : (
              <div key={field.id} className={BOX}>
                {content}
              </div>
            );
          })}
          {job && takesRejects && (
            <div className={BOX}>
              <span className="text-muted-foreground text-xs">Rejected</span>
              <span className="text-xl font-semibold tabular-nums">{formatCount(rejected)}</span>
            </div>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="flex items-center gap-2 border-t p-4">
          {job ? (
            <>
              {takesRejects && (
                <Button
                  variant="outline"
                  className="border-border h-14 flex-1 rounded-lg"
                  onClick={act('rejects')}
                >
                  <PlusIcon aria-hidden="true" /> Add rejection
                </Button>
              )}
              <Button className="h-14 flex-1 rounded-lg" onClick={act('end')}>
                <CheckCircleIcon aria-hidden="true" /> End job
              </Button>
              <PageMenu
                label="More"
                items={[
                  { label: 'Pause job', onSelect: () => onPause(remaining) },
                  { label: 'Move to another machine', onSelect: act('move') },
                ]}
              />
            </>
          ) : (
            <Button className="h-14 w-full rounded-lg text-base" onClick={act('start')}>
              <PlayIcon weight="fill" aria-hidden="true" /> Start job
            </Button>
          )}
        </div>
      )}

      {editing && job && <FieldDialog jobId={job.id} field={editing} onClose={() => setEditing(undefined)} />}
    </section>
  );
}
