import { oeeContextKeys } from '@vizibble/shared/context';
import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { PickField } from '@/app/pages/job-cards/components/pick-field';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { useFetchPickLists } from '@/app/pages/production-setup/shared/hooks/use-lists';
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
import { Input } from '@/app/shared/components/ui/input';
import { Label } from '@/app/shared/components/ui/label';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** What, who, how many; anything else the template adds comes after. */
const ORDER = ['item', 'operator', 'target'];

const rank = (key: string) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length);

const isFuture = (date: Date) => date.getTime() > Date.now();

const fail = (title: string, description: string) => toast({ variant: 'destructive', title, description });

/**
 * Starts a job, or with `job` changes the running one. A new operator or target stays on the same
 * job; a new item ends it and starts the next.
 */
export function JobDialog({
  deviceId,
  deviceName,
  job,
  lastEndedAt,
  onClose,
}: {
  deviceId: string;
  deviceName: string;
  job?: JobCard;
  lastEndedAt?: Date | null;
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const contextQuery = useFetchDeviceContext(organisation.id, deviceId);

  const listsQuery = useFetchPickLists(organisation.id);

  const { data: deviceContext } = contextQuery;

  const { data: lists } = listsQuery;

  const { create, update } = useJobCardMutations(organisation.id);

  const [values, setValues] = useState<Record<string, string>>({});

  const [at, setAt] = useState<string | null>(null);

  const [previousEnd, setPreviousEnd] = useState<string | null>(null);

  const [otherTime, setOtherTime] = useState(false);

  const [timeError, setTimeError] = useState<{ field: 'time' | 'previous'; message: string }>();

  const optionsOf = (key: string) =>
    lists?.find((list) => list.key === key)?.options.map((option) => option.name) ?? [];

  const templateKeys = deviceContext?.current ?? [];

  // Speed comes from the item's list entry, so it is only typed when there is no list.
  const hidden: string[] = [oeeContextKeys.rejected];

  if (optionsOf('item').length > 0 && templateKeys.some((key) => key.key === 'item')) {
    hidden.push(oeeContextKeys.idealRate, oeeContextKeys.countsPerUnit);
  }

  const keys = templateKeys
    .filter((key) => !hidden.includes(key.key))
    .sort((a, b) => rank(a.key) - rank(b.key));

  // A change starts from what is on the machine now; a new job starts empty.
  const before = (key: string) =>
    job ? String(templateKeys.find((item) => item.key === key)?.value ?? '') : '';

  const newItem = Boolean(job) && values.item !== undefined && values.item !== before('item');

  // The old target belongs to the old item.
  const valueOf = (key: string) => values[key] ?? (newItem && key === 'target' ? '' : before(key));

  const set = (key: string, value: string) => setValues((current) => ({ ...current, [key]: value }));

  const startsJob = !job || newItem;

  const title = startsJob ? "Couldn't start the job" : "Couldn't change the job";

  const submit = async () => {
    const time = at ? new Date(at) : new Date();

    const endsAt = previousEnd ? new Date(previousEnd) : time;

    const reject = (field: 'time' | 'previous', message: string) => {
      setOtherTime(true);
      setTimeError({ field, message });
    };

    if (isFuture(time)) {
      return reject('time', 'Pick a time that is not in the future.');
    }
    if (job && (newItem ? endsAt : time) <= job.started_at) {
      return reject(newItem && previousEnd ? 'previous' : 'time', 'Pick a time after the job started.');
    }
    if (newItem && endsAt > time) {
      return reject('previous', "Set 'Last job ended' before the new start time.");
    }
    if (!job && lastEndedAt && time < lastEndedAt) {
      return reject('time', 'Another job was running then. Pick a later time.');
    }
    const trimmed = keys.map((key) => ({ key: key.key, value: valueOf(key.key).trim() }));

    let ended = false;

    try {
      if (job && !newItem) {
        const changed = trimmed
          .filter(({ key, value }) => value !== before(key))
          .map(({ key, value }) => ({ key, value: value || null }));

        if (changed.length > 0) {
          await update.mutateAsync({ id: job.id, values: { at: time.toISOString(), values: changed } });
          toast({ variant: 'success', title: 'Job changed' });
        }

        return onClose();
      }
      if (job) {
        await update.mutateAsync({ id: job.id, values: { ended_at: endsAt.toISOString() } });
        ended = true;
      }
      await create.mutateAsync({
        device_id: deviceId,
        started_at: time.toISOString(),
        values: trimmed.filter(({ value }) => value !== ''),
      });
      toast({ variant: 'success', title: 'Job started' });
      onClose();
    } catch (cause) {
      fail(ended ? 'The job ended but the new one did not start' : title, getErrorMessage(cause));
      if (ended) {
        onClose();
      }
    }
  };

  const isPending = create.isPending || update.isPending;

  let heading = 'Change job';

  let action = 'Change job';

  if (!job) {
    heading = 'Start job';
    action = 'Start job';
  } else if (newItem) {
    action = 'Start new job';
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {heading} on {deviceName}
          </DialogTitle>
          <DialogDescription>
            {newItem
              ? 'A new item starts a new job. The current one ends.'
              : 'Leave empty what you do not know.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          {(!deviceContext || !lists) &&
            (contextQuery.isError || listsQuery.isError ? (
              <div className="flex items-center justify-between gap-2">
                <p className="text-destructive text-sm">Couldn&apos;t load the job form.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void Promise.all([contextQuery.refetch(), listsQuery.refetch()])}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <Spinner className="mx-auto" />
            ))}
          {deviceContext &&
            lists &&
            keys.map((key) => {
              const id = `job-${key.key}`;

              const options = key.data_type === 'number' ? [] : optionsOf(key.key);

              return (
                <div key={key.id} className="grid gap-2">
                  <Label htmlFor={id}>{key.label}</Label>
                  {options.length > 0 ? (
                    <PickField
                      id={id}
                      label={key.label}
                      value={valueOf(key.key)}
                      options={options}
                      onChange={(value) => set(key.key, value)}
                    />
                  ) : (
                    <Input
                      id={id}
                      type={key.data_type === 'number' ? 'number' : 'text'}
                      inputMode={key.data_type === 'number' ? 'decimal' : 'text'}
                      step="any"
                      value={valueOf(key.key)}
                      onChange={(event) => set(key.key, event.target.value)}
                    />
                  )}
                </div>
              );
            })}
          {!otherTime && (
            <Button
              type="button"
              variant="link"
              className="justify-self-start px-0"
              onClick={() => setOtherTime(true)}
            >
              {startsJob ? 'Started earlier? Set the time' : 'Changed earlier? Set the time'}
            </Button>
          )}
          {otherTime && newItem && (
            <DateTimeField
              id="job-previous-end"
              label="Last job ended, if earlier"
              value={previousEnd}
              onChange={(value) => {
                setPreviousEnd(value);
                setTimeError(undefined);
              }}
              error={timeError?.field === 'previous' ? timeError.message : null}
            />
          )}
          {otherTime && (
            <DateTimeField
              id="job-time"
              label={startsJob ? 'Start time' : 'Change time'}
              value={at}
              onChange={(value) => {
                setAt(value);
                setTimeError(undefined);
              }}
              error={timeError?.field === 'time' ? timeError.message : null}
            />
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isPending} disabled={!deviceContext || !lists}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
