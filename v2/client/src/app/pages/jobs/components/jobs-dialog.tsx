import type { TemplateKey } from '@vizibble/shared/context';
import type { Job } from '@vizibble/shared/jobs';
import type { PickList } from '@vizibble/shared/lists';
import { useState } from 'react';

import { PickField } from '@/app/pages/jobs/components/pick-field';
import { type Moment, StartField } from '@/app/pages/jobs/components/start-field';
import type { useJobActions } from '@/app/pages/jobs/shared/hooks/use-job-actions';
import { jobTitle, overlapping, type Stretch } from '@/app/pages/jobs/shared/lib/job';
import { isEntered, isFilled, keyErrors } from '@/app/pages/jobs/shared/lib/job-fields';
import { entered, initialValues } from '@/app/pages/jobs/shared/lib/job-form';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { Button } from '@/app/shared/components/ui/button';
import { Checkbox } from '@/app/shared/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldError } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { formatWhen } from '@/app/shared/utils/time/format-date';

export type JobDevice = {
  id: string;
  name: string;
  locationId: string;
  locationName: string;
  keys: TemplateKey[];
  /** Its last job, which a new one starts from. */
  last?: Job;
  state: string;
};

const ALL = 'all';

/** Starts, plans or adds jobs on several devices at once, each with its own details. */
export function JobsDialog({
  devices,
  lists,
  moments,
  stretches,
  actions,
  timezone,
  now,
  onClose,
}: {
  devices: JobDevice[];
  lists: PickList[];
  moments: Moment[];
  stretches: Stretch[];
  actions: ReturnType<typeof useJobActions>;
  timezone: string | undefined;
  now: Date;
  onClose: () => void;
}) {
  const running = (deviceId: string) =>
    stretches.find((other) => other.deviceId === deviceId && other.run && !other.to);

  // Free devices are what this is usually for.
  const [picked, setPicked] = useState(
    () => new Set(devices.filter((device) => !running(device.id)).map((device) => device.id)),
  );

  const [rows, setRows] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(
      devices.map((device) => [
        device.id,
        initialValues(device.keys.filter(isEntered), device.last?.values ?? [], lists),
      ]),
    ),
  );

  const [shared, setShared] = useState<Record<string, string>>({});

  const [start, setStart] = useState<Date | null>(null);

  const [end, setEnd] = useState<Date | null>(null);

  const [location, setLocation] = useState(ALL);

  const [attempted, setAttempted] = useState(false);

  const [failure, setFailure] = useState<string>();

  const at = start ?? now;

  const isPlan = at > now;

  const shown = devices.filter((device) => location === ALL || device.locationId === location);

  const chosen = shown.filter((device) => picked.has(device.id));

  const locations = new Map(devices.map((device) => [device.locationId, device.locationName]));

  const time = (date: Date) => formatWhen(date, timezone, now);

  const asked = (device: JobDevice) =>
    device.keys.filter((key) => isEntered(key) && !isFilled(key, device.keys));

  // Details every chosen device asks for can be set together.
  const common = [...new Map(shown.flatMap(asked).map((key) => [key.key, key])).values()].filter(
    (key) => shown.filter((device) => asked(device).some((own) => own.key === key.key)).length > 1,
  );

  const clashOf = (device: JobDevice) =>
    overlapping(stretches, { deviceId: device.id, from: at, to: end, planned: isPlan }, now);

  const missing = (device: JobDevice) =>
    Object.values(keyErrors(device.keys.filter(isEntered), lists, (key) => rows[device.id]?.[key] ?? ''))[0];

  const clashes = chosen.filter(clashOf).length;

  let problem = clashes > 0 ? `${clashes} ${clashes === 1 ? 'overlap' : 'overlaps'}` : undefined;

  if (end && end <= at) {
    problem = 'End must be after start';
  } else if (!isPlan && end && end > now) {
    problem = 'End is in the future';
  }

  const setRow = (ids: string[], key: string, value: string) =>
    setRows((current) => ({
      ...current,
      ...Object.fromEntries(
        ids.flatMap((id) =>
          current[id] && key in current[id] ? [[id, { ...current[id], [key]: value }]] : [],
        ),
      ),
    }));

  const field = (
    id: string,
    key: TemplateKey,
    value: string,
    onChange: (value: string) => void,
    label = key.label,
  ) =>
    key.uses_list ? (
      <PickField id={id} label={label} listKey={key.key} value={value} onChange={onChange} />
    ) : (
      <Input
        id={id}
        aria-label={label}
        placeholder={label}
        type={key.data_type === 'number' ? 'number' : 'text'}
        inputMode={key.data_type === 'number' ? 'decimal' : 'text'}
        step="any"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    );

  const save = async () => {
    setAttempted(true);
    setFailure(undefined);
    if (problem || chosen.length === 0 || chosen.some(missing)) {
      return;
    }
    try {
      await actions.add(
        chosen.map((device) => ({
          device_id: device.id,
          values: entered(rows[device.id] ?? {}).filter(({ value }) => value !== null),
          starts_at: start?.toISOString(),
          ends_at: end?.toISOString(),
        })),
      );
      onClose();
    } catch (cause) {
      setFailure(getErrorMessage(cause));
    }
  };

  const allPicked = chosen.length === shown.length && shown.length > 0;

  return (
    <Dialog open onOpenChange={(open) => !open && !actions.isPending && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className="flex flex-col overflow-hidden max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-full max-sm:translate-0 max-sm:rounded-none max-sm:border-0 sm:max-h-[calc(100dvh-2rem)] sm:max-w-4xl"
      >
        <DialogHeader>
          <DialogTitle>Add jobs</DialogTitle>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="-mx-1 grid min-h-0 flex-1 content-start gap-5 overflow-y-auto px-1">
            <StartField
              label="Start"
              moments={moments}
              value={start}
              onChange={setStart}
              timezone={timezone}
              now={now}
            />
            {end ? (
              <DateTimeField
                id="jobs-end"
                label="End"
                value={end.toISOString()}
                onChange={(next) => setEnd(next ? new Date(next) : null)}
              />
            ) : (
              start && (
                <Button
                  variant="link"
                  className="justify-self-start px-0"
                  onClick={() =>
                    setEnd(
                      new Date(
                        isPlan
                          ? at.getTime() + 2 * 3_600_000
                          : Math.min(now.getTime(), at.getTime() + 3_600_000),
                      ),
                    )
                  }
                >
                  Add end
                </Button>
              )
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Checkbox
                  aria-label="Select all"
                  className="size-5"
                  checked={allPicked}
                  onCheckedChange={() =>
                    setPicked((current) => {
                      const next = new Set(current);

                      for (const { id } of shown) {
                        if (allPicked) {
                          next.delete(id);
                        } else {
                          next.add(id);
                        }
                      }

                      return next;
                    })
                  }
                />
                <span className="text-sm font-medium">{chosen.length} selected</span>
              </div>
              {locations.size > 1 && (
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger aria-label="Location" className="w-auto min-w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All locations</SelectItem>
                    {[...locations].map(([id, name]) => (
                      <SelectItem key={id} value={id}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            {chosen.length > 1 && common.length > 0 && (
              <fieldset className="bg-muted grid gap-2 rounded-2xl p-3">
                <legend className="sr-only">Set all selected</legend>
                <span aria-hidden="true" className="text-sm font-medium">
                  Set all selected
                </span>
                <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
                  {common.map((key) => (
                    <div key={key.key}>
                      {field(`all-${key.key}`, key, shared[key.key] ?? '', (value) => {
                        setShared((current) => ({ ...current, [key.key]: value }));
                        if (value) {
                          setRow(
                            chosen.map((device) => device.id),
                            key.key,
                            value,
                          );
                        }
                      })}
                    </div>
                  ))}
                </div>
              </fieldset>
            )}

            <ul className="grid gap-2">
              {shown.map((device) => {
                const on = picked.has(device.id);

                const clash = on ? clashOf(device) : undefined;

                const busy = running(device.id);

                const error = clash
                  ? `Overlaps ${jobTitle(clash.run ?? clash.job)}, ${time(clash.from)}`
                  : on && attempted && missing(device);

                return (
                  <li
                    key={device.id}
                    className={`grid gap-3 rounded-2xl border p-3 sm:grid-cols-[11rem_1fr] sm:items-center ${on ? 'bg-card' : 'border-transparent'}`}
                  >
                    <div className="flex min-h-11 items-center gap-3">
                      <Checkbox
                        aria-label={device.name}
                        className="size-5"
                        checked={on}
                        onCheckedChange={() =>
                          setPicked((current) => {
                            const next = new Set(current);

                            if (!next.delete(device.id)) {
                              next.add(device.id);
                            }

                            return next;
                          })
                        }
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{device.name}</span>
                        <span className="text-muted-foreground block truncate text-xs">
                          {busy?.run ? `${jobTitle(busy.run)} running` : device.state}
                        </span>
                      </span>
                    </div>
                    {on && (
                      <div className="grid gap-2">
                        <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
                          {asked(device).map((key) => (
                            <div key={key.key}>
                              {field(
                                `${device.id}-${key.key}`,
                                key,
                                rows[device.id]?.[key.key] ?? '',
                                (value) => setRow([device.id], key.key, value),
                              )}
                            </div>
                          ))}
                        </div>
                        {error ? (
                          <FieldError>{error}</FieldError>
                        ) : (
                          busy?.run &&
                          !isPlan &&
                          !end && (
                            <p className="text-muted-foreground text-sm">
                              {jobTitle(busy.run)} ends {time(at)}
                            </p>
                          )
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <DialogFooter className="border-t pt-4 sm:items-center">
            <div className="sm:mr-auto" aria-live="polite">
              <FieldError>{problem ?? failure}</FieldError>
            </div>
            <Button variant="ghost" disabled={actions.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={actions.isPending}
              disabled={chosen.length === 0 || Boolean(problem)}
            >
              {isPlan ? 'Plan' : end ? 'Add' : 'Start'} {chosen.length} {chosen.length === 1 ? 'job' : 'jobs'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
