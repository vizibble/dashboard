import { CalendarBlankIcon, CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import type { Job, JobSchedule } from '@vizibble/shared/jobs';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchActivitiesIn } from '@/app/pages/activity/shared/hooks/use-activity-queries';
import type { JobTarget } from '@/app/pages/jobs/components/job-dialog';
import {
  type BoardRow,
  type Kind,
  kindOf,
  KINDS,
  ScheduleBoard,
  ScheduleList,
} from '@/app/pages/jobs/components/schedule-board';
import type { useJobActions } from '@/app/pages/jobs/shared/hooks/use-job-actions';
import { useFetchJobSchedule } from '@/app/pages/jobs/shared/hooks/use-job-queries';
import { jobTitle, overlapping, type Stretch, stretchesOf } from '@/app/pages/jobs/shared/lib/job';
import { addDays, unassignedOf, weekStart } from '@/app/pages/jobs/shared/lib/schedule';
import { SearchInput } from '@/app/shared/components/forms/search-input';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import { Button } from '@/app/shared/components/ui/button';
import { Calendar } from '@/app/shared/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { toast } from '@/app/shared/hooks/use-toast';
import { cn } from '@/app/shared/utils/cn';
import { formatWhen } from '@/app/shared/utils/time/format-date';

const ALL = 'all';

const CHOICE =
  'text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring min-h-9 cursor-pointer rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none aria-pressed:shadow-sm pointer-coarse:min-h-11';

/** A calendar date as noon local time, so no timezone turns it into its neighbour. */
const asDate = (date: string) => new Date(`${date}T12:00:00`);

const dayLabel = (date: string, weekday = false) =>
  asDate(date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    weekday: weekday ? 'short' : undefined,
  });

function periodLabel({ date, today }: JobSchedule, days: number) {
  if (days > 1) {
    return `${dayLabel(date)} to ${dayLabel(addDays(date, days - 1))}`;
  }
  const near = { [addDays(today, -1)]: 'Yesterday', [today]: 'Today', [addDays(today, 1)]: 'Tomorrow' }[date];

  return near ? `${near}, ${dayLabel(date)}` : dayLabel(date, true);
}

/** Past, running and planned jobs over time, one line per device. */
export function Schedule({
  devices,
  canEdit,
  actions,
  now,
  onOpen,
}: {
  devices: { id: string; name: string; locationName: string }[];
  canEdit: boolean;
  actions: ReturnType<typeof useJobActions>;
  now: Date;
  onOpen: (target: JobTarget, known: Job[]) => void;
}) {
  const { organisation } = useOrganisationContext();

  const [date, setDate] = useState<string>();

  const [days, setDays] = useState(1);

  const [only, setOnly] = useState<Kind>();

  const [location, setLocation] = useState(ALL);

  const [search, setSearch] = useState('');

  const [picking, setPicking] = useState(false);

  const query = useFetchJobSchedule(organisation.id, { date, days });

  const schedule = query.data;

  const past = schedule && schedule.to <= now;

  // How each device ran on that day; a week is too much to ask for at once.
  const activities = useFetchActivitiesIn(
    organisation.id,
    devices.map((device) => device.id),
    days > 1 ? undefined : schedule,
    now,
  );

  if (query.isError && !schedule) {
    return (
      <EmptyState
        title="Couldn't load the schedule"
        action={<Button onClick={() => void query.refetch()}>Try again</Button>}
      />
    );
  }
  if (!schedule) {
    return <LoadingState label="Loading" variant="inline" />;
  }
  const inside = ({ from, to }: Stretch) => from < schedule.to && (to ?? now) > schedule.from;

  const all = stretchesOf(schedule.jobs).filter((stretch) => inside(stretch) || !stretch.run);

  const rows = devices
    .map((device, index): BoardRow => {
      const stretches = all.filter((stretch) => stretch.deviceId === device.id);

      const activity = activities[index]?.data;

      return {
        id: device.id,
        name: device.name,
        location: device.locationName,
        stretches,
        activity,
        unassigned: activity?.has_rule ? unassignedOf(activity, stretches) : [],
      };
    })
    .filter(
      (row) =>
        (location === ALL || row.location === location) &&
        row.name.toLowerCase().includes(search.trim().toLowerCase()),
    );

  const count = (kind: Kind, row: BoardRow) =>
    kind === 'unassigned'
      ? row.unassigned.length
      : row.stretches.filter((stretch) => kindOf(stretch) === kind).length;

  const shown = rows.filter((row) => !only || count(only, row) > 0);

  const locations = [...new Set(devices.map((device) => device.locationName))];

  const go = (next: string | undefined, length = days) => {
    setDate(next && length > 1 ? weekStart(next) : next);
    setDays(length);
  };

  const step = (by: number) => go(addDays(schedule.date, by * days));

  const open = (row: BoardRow, target: Partial<JobTarget>) =>
    onOpen({ deviceId: row.id, deviceName: row.name, ...target }, schedule.jobs);

  const handlers = {
    canEdit,
    now,
    schedule,
    rows: shown,
    onOpen: (stretch: Stretch) => {
      if (canEdit) {
        onOpen(
          {
            deviceId: stretch.deviceId,
            deviceName: stretch.run?.device_name ?? stretch.job.device_name,
            job: stretch.job,
            run: stretch.run,
          },
          schedule.jobs,
        );
      }
    },
    onAssign: (row: BoardRow, item: BoardRow['unassigned'][number]) =>
      open(row, { from: item.from, to: item.running ? null : item.to }),
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="flex items-center gap-1 max-sm:w-full">
          <Button variant="outline" size="icon" aria-label="Previous" onClick={() => step(-1)}>
            <CaretLeftIcon aria-hidden="true" />
          </Button>
          <Popover open={picking} onOpenChange={setPicking}>
            <PopoverTrigger asChild>
              <Button variant="ghost" className="min-w-40 max-sm:flex-1">
                <CalendarBlankIcon aria-hidden="true" /> {periodLabel(schedule, days)}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-3">
              <Calendar
                selected={asDate(schedule.date)}
                onSelect={(day) => {
                  go(day.toLocaleDateString('en-CA'));
                  setPicking(false);
                }}
              />
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" aria-label="Next" onClick={() => step(1)}>
            <CaretRightIcon aria-hidden="true" />
          </Button>
          {date !== undefined && (
            <Button variant="ghost" onClick={() => go(days > 1 ? schedule.today : undefined)}>
              Today
            </Button>
          )}
        </div>
        <div role="group" aria-label="Period" className="bg-muted flex rounded-full p-1">
          {[
            { length: 1, name: 'Day' },
            { length: 7, name: 'Week' },
          ].map(({ length, name }) => (
            <button
              key={name}
              type="button"
              aria-pressed={days === length}
              className={CHOICE}
              onClick={() => days !== length && go(length > 1 ? schedule.date : undefined, length)}
            >
              {name}
            </button>
          ))}
        </div>
        {locations.length > 1 && (
          <Select value={location} onValueChange={setLocation}>
            <SelectTrigger aria-label="Location" className="w-auto min-w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All locations</SelectItem>
              {locations.map((name) => (
                <SelectItem key={name} value={name}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {devices.length > 6 && (
          <SearchInput
            size="compact"
            placeholder="Search devices"
            aria-label="Search devices"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch('')}
            containerClassName="flex-none sm:max-w-56"
          />
        )}
        <div role="group" aria-label="Show" className="flex flex-wrap gap-2 md:ml-auto">
          {(Object.keys(KINDS) as Kind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={only === kind}
              className={cn(
                'focus-visible:ring-ring aria-pressed:ring-foreground min-h-8 cursor-pointer rounded-lg border-2 px-2.5 text-xs focus-visible:ring-2 focus-visible:outline-none aria-pressed:ring-2 pointer-coarse:min-h-11',
                KINDS[kind].className,
              )}
              onClick={() => setOnly(only === kind ? undefined : kind)}
            >
              {KINDS[kind].label}{' '}
              <span className="font-semibold tabular-nums">
                {rows.reduce((total, row) => total + count(kind, row), 0)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="No results" />
      ) : (
        <div className={cn('transition-opacity', query.isPlaceholderData && 'opacity-50')}>
          <div className="md:hidden">
            <ScheduleList
              {...handlers}
              onAdd={(row) => open(row, { from: schedule.from > now || past ? schedule.from : null })}
            />
          </div>
          <div className="hidden md:block">
            <ScheduleBoard
              {...handlers}
              days={days}
              onAdd={(row, from) => {
                const next = row.stretches.find((stretch) => stretch.run && stretch.from > from);

                const free = row.unassigned.find((item) => item.from > from);

                // A gap in the past ends where the next work began.
                const until = [next?.from, free?.from]
                  .filter((time) => time !== undefined)
                  .sort((a, b) => a.getTime() - b.getTime())[0];

                open(row, { from, to: from < now ? (until ?? null) : null });
              }}
              onMove={(stretch, row, from) => {
                const to =
                  stretch.to && new Date(from.getTime() + stretch.to.getTime() - stretch.from.getTime());

                const clash = overlapping(
                  all,
                  { deviceId: row.id, from, to, planned: true, except: stretch },
                  now,
                );

                if (from <= now || clash) {
                  toast({
                    variant: 'warning',
                    title: clash ? `Overlaps ${jobTitle(clash.job)} on ${row.name}` : 'Time is in the past',
                  });

                  return;
                }
                void actions.plan(
                  stretch.job,
                  {
                    device_id: row.id,
                    planned_start: from.toISOString(),
                    planned_end: to?.toISOString() ?? null,
                  },
                  `${jobTitle(stretch.job)} moved to ${row.name}, ${formatWhen(from, schedule.timezone, now)}`,
                );
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
