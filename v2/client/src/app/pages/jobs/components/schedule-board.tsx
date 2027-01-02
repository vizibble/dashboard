import type { Activity } from '@vizibble/shared/activity';
import type { JobSchedule } from '@vizibble/shared/jobs';
import { type PointerEvent, useState } from 'react';

import { STATE_COLORS } from '@/app/pages/activity/shared/lib/format';
import { isLate, jobSubtitle, jobTitle, type Stretch } from '@/app/pages/jobs/shared/lib/job';
import { boardRange, type Unassigned } from '@/app/pages/jobs/shared/lib/schedule';
import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';
import { formatTimestamp, formatWhen } from '@/app/shared/utils/time/format-date';

export type BoardRow = {
  id: string;
  name: string;
  location: string;
  stretches: Stretch[];
  unassigned: Unassigned[];
  activity?: Activity;
};

export type Kind = 'done' | 'running' | 'planned' | 'unassigned';

export const KINDS: Record<Kind, { label: string; className: string }> = {
  done: { label: 'Completed', className: 'bg-muted-foreground/20 border-transparent' },
  running: { label: 'Running', className: 'bg-tint-green border-emerald-500' },
  planned: { label: 'Planned', className: 'bg-tint-cyan border-dashed border-primary' },
  unassigned: { label: 'Unassigned', className: 'bg-tint-amber border-amber-400' },
};

export const kindOf = ({ run, to }: Stretch): Kind => {
  if (!run) {
    return 'planned';
  }

  return to ? 'done' : 'running';
};

const HOUR = 60 * 60_000;

/** A plan without an end is drawn this long. */
const OPEN_PLAN_MS = HOUR;

const DRAG_STEP_MS = 10 * 60_000;

const CLICK_STEP_MS = 30 * 60_000;

const BLOCK =
  'focus-visible:ring-ring absolute top-2 h-14 cursor-pointer overflow-hidden rounded-xl border-2 px-2.5 py-1 text-left text-sm leading-tight whitespace-nowrap focus-visible:ring-2 focus-visible:outline-none hover:brightness-95';

type Props = {
  schedule: JobSchedule;
  days: number;
  rows: BoardRow[];
  canEdit: boolean;
  now: Date;
  onOpen: (stretch: Stretch) => void;
  onAssign: (row: BoardRow, unassigned: Unassigned) => void;
  onAdd: (row: BoardRow, from: Date) => void;
  onMove: (stretch: Stretch, row: BoardRow, from: Date) => void;
};

/** Groups rows by location, in order, when there is more than one. */
function byLocation(rows: BoardRow[]) {
  const groups = [...Map.groupBy(rows, (row) => row.location)];

  return groups.map(([name, items]) => ({ name: groups.length > 1 ? name : undefined, items }));
}

function suffix({ job, run, to }: Stretch, now: Date) {
  if (isLate(job, now)) {
    return ', Late';
  }

  return run && to && job.status === 'paused' && run.id === job.runs.at(-1)?.id ? ', Paused' : '';
}

/** The jobs of a day or week, one line per device. Drag a planned job to move it. */
export function ScheduleBoard({
  schedule,
  days,
  rows,
  canEdit,
  now,
  onOpen,
  onAssign,
  onAdd,
  onMove,
}: Props) {
  const { timezone } = schedule;

  const week = days > 1;

  const { from, to } = boardRange(
    schedule,
    days,
    rows.flatMap((row) => [...row.stretches, ...row.unassigned]),
    now,
  );

  const length = to - from;

  const left = (time: Date | number) => Math.min(100, Math.max(0, ((Number(time) - from) / length) * 100));

  const live = now.getTime() >= from && now.getTime() < to;

  const hours = length / HOUR;

  let step = 1;

  if (week) {
    step = 24;
  } else if (hours > 14) {
    step = 2;
  }
  const ticks = Array.from(
    { length: Math.ceil(hours / step) },
    (_, index) => new Date(from + index * step * HOUR),
  );

  const lines = week ? ticks.slice(1) : schedule.shifts.slice(1).map((shift) => shift.from);

  const grid = { gridTemplateColumns: `8rem minmax(${week ? 150 : 44}rem, 1fr)` };

  const label = (tick: Date) =>
    week
      ? tick.toLocaleDateString(undefined, { timeZone: timezone, weekday: 'short', day: 'numeric' })
      : tick.toLocaleTimeString(undefined, { timeZone: timezone, hour: 'numeric', hourCycle: 'h12' });

  return (
    <div className="bg-card scrollbar-subtle max-h-[calc(100dvh-15rem)] min-h-72 overflow-auto rounded-2xl pb-3">
      <div className="bg-card sticky top-0 z-20 pt-3">
        {!week && schedule.shifts.length > 1 && (
          <div className="grid" style={grid}>
            <span className="bg-card sticky left-0 z-10" />
            <div className="relative h-7">
              {schedule.shifts.map((shift) => (
                <span
                  key={shift.from.toISOString()}
                  className="bg-muted border-card absolute inset-y-0 overflow-hidden rounded-lg border-r-4 px-2 py-1 text-xs font-medium whitespace-nowrap"
                  style={{ left: `${left(shift.from)}%`, width: `${left(shift.to) - left(shift.from)}%` }}
                >
                  {shift.name}{' '}
                  <span className="text-muted-foreground font-normal">
                    {formatTimestamp(shift.from, timezone, false)} to{' '}
                    {formatTimestamp(shift.to, timezone, false)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
        <div className="grid" style={grid}>
          <span className="bg-card sticky left-0 z-10" />
          <div className="text-muted-foreground relative h-9 border-b text-xs">
            {ticks.map((tick) => (
              <span key={tick.toISOString()} className="absolute top-1" style={{ left: `${left(tick)}%` }}>
                {label(tick)}
              </span>
            ))}
            {live && (
              <span
                className="absolute bottom-0 -translate-x-1/2 rounded-full bg-rose-600 px-2 py-0.5 font-medium text-white"
                style={{ left: `${left(now)}%` }}
              >
                {formatTimestamp(now, timezone, false)}
              </span>
            )}
          </div>
        </div>
      </div>

      {byLocation(rows).map(({ name, items }) => (
        <div key={name ?? 'all'}>
          {name && <h3 className="sticky left-0 w-fit px-4 pt-4 pb-1 text-sm font-semibold">{name}</h3>}
          {items.map((row) => (
            <div key={row.id} className="grid" style={grid}>
              <span className="bg-card sticky left-0 z-10 flex items-center gap-2 pr-2 pl-4 text-sm font-medium">
                <span className="min-w-0 truncate">{row.name}</span>
              </span>
              <Track
                row={row}
                canEdit={canEdit}
                now={now}
                snap={week ? HOUR : CLICK_STEP_MS}
                range={{ from, length }}
                onAdd={(at) => onAdd(row, at)}
                timezone={timezone}
              >
                <span
                  aria-hidden="true"
                  className="bg-muted/60 pointer-events-none absolute inset-y-0 left-0"
                  style={{ width: `${left(now)}%` }}
                />
                {lines.map((line) => (
                  <span
                    key={line.toISOString()}
                    aria-hidden="true"
                    className="border-border pointer-events-none absolute inset-y-0 border-l"
                    style={{ left: `${left(line)}%` }}
                  />
                ))}
                {row.stretches.map((stretch) => (
                  <Block
                    key={stretch.run?.id ?? stretch.job.id}
                    stretch={stretch}
                    start={left(stretch.from)}
                    end={left(
                      stretch.to ?? (stretch.run ? now : new Date(stretch.from.getTime() + OPEN_PLAN_MS)),
                    )}
                    narrow={week}
                    carried={stretch.from.getTime() < from}
                    length={length}
                    now={now}
                    timezone={timezone}
                    onOpen={() => onOpen(stretch)}
                    onMove={
                      canEdit && !stretch.run
                        ? (deviceId, at) =>
                            onMove(stretch, rows.find((item) => item.id === deviceId) ?? row, at)
                        : undefined
                    }
                  />
                ))}
                {row.unassigned.map((item) => (
                  <button
                    key={item.from.toISOString()}
                    type="button"
                    disabled={!canEdit}
                    className={cn(BLOCK, KINDS.unassigned.className)}
                    style={{
                      left: `${left(item.from)}%`,
                      width: `max(${left(item.to) - left(item.from)}%, 1.5rem)`,
                    }}
                    onClick={() => onAssign(row, item)}
                  >
                    <span className="block font-medium">Unassigned</span>
                    <span className="block text-xs">{formatTimestamp(item.from, timezone, false)}</span>
                  </button>
                ))}
                {!week &&
                  row.activity?.periods.map((period) => (
                    <span
                      key={period.from.toISOString()}
                      aria-hidden="true"
                      className={`pointer-events-none absolute bottom-1.5 h-1 ${STATE_COLORS[period.state]}`}
                      style={{
                        left: `${left(period.from)}%`,
                        width: `${left(period.to) - left(period.from)}%`,
                      }}
                    />
                  ))}
                {live && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-rose-600"
                    style={{ left: `${left(now)}%` }}
                  />
                )}
              </Track>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** One device's line. The pointer shows the time a click adds a job at. */
function Track({
  row,
  canEdit,
  now,
  snap,
  range,
  onAdd,
  timezone,
  children,
}: {
  row: BoardRow;
  canEdit: boolean;
  now: Date;
  snap: number;
  range: { from: number; length: number };
  onAdd: (at: Date) => void;
  timezone: string;
  children: React.ReactNode;
}) {
  const [hover, setHover] = useState<Date>();

  const timeAt = (clientX: number, element: HTMLElement) => {
    const box = element.getBoundingClientRect();

    return new Date(
      range.from + Math.floor((((clientX - box.left) / box.width) * range.length) / snap) * snap,
    );
  };

  const isBlock = (target: EventTarget) => target instanceof Element && target.closest('button') !== null;

  return (
    // The Add jobs button does the same for the keyboard.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      data-device={row.id}
      className={cn('relative h-20 border-b', canEdit && 'cursor-pointer')}
      onPointerMove={(event) =>
        canEdit &&
        event.pointerType === 'mouse' &&
        setHover(isBlock(event.target) ? undefined : timeAt(event.clientX, event.currentTarget))
      }
      onPointerLeave={() => setHover(undefined)}
      onClick={(event) => {
        if (!canEdit || isBlock(event.target)) {
          return;
        }
        const at = timeAt(event.clientX, event.currentTarget);

        // Close to where a job ended means right after it.
        const before = row.stretches.findLast(
          ({ to }) => to && to.getTime() > at.getTime() - snap && to.getTime() <= at.getTime() + snap,
        );

        onAdd(before?.to ?? at);
      }}
    >
      {children}
      {hover && (
        <span
          aria-hidden="true"
          className="border-primary text-accent-foreground pointer-events-none absolute top-2 grid h-14 place-items-center rounded-xl border-2 border-dashed px-2 text-xs font-medium whitespace-nowrap"
          style={{ left: `${((hover.getTime() - range.from) / range.length) * 100}%` }}
        >
          + {formatWhen(hover, timezone, now)}
        </span>
      )}
    </div>
  );
}

function Block({
  stretch,
  start,
  end,
  narrow,
  carried,
  length,
  now,
  timezone,
  onOpen,
  onMove,
}: {
  stretch: Stretch;
  start: number;
  end: number;
  narrow: boolean;
  /** Began before the board does. */
  carried: boolean;
  length: number;
  now: Date;
  timezone: string;
  onOpen: () => void;
  onMove?: (deviceId: string, at: Date) => void;
}) {
  const [drag, setDrag] = useState<{ x: number; y: number; dx: number; dy: number; at: Date }>();

  const moved = drag !== undefined && Math.hypot(drag.dx, drag.dy) > 5;

  const source = stretch.run ?? stretch.job;

  const from = formatWhen(stretch.from, timezone, now);

  let until = 'now';

  if (stretch.to) {
    until = formatWhen(stretch.to, timezone, now);
  } else if (!stretch.run) {
    until = '';
  }

  // On a touch screen a drag scrolls the board; the job's form moves it there.
  const begin = (event: PointerEvent<HTMLButtonElement>) => {
    if (onMove && event.pointerType === 'mouse' && event.button === 0) {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ x: event.clientX, y: event.clientY, dx: 0, dy: 0, at: stretch.from });
    }
  };

  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const width = event.currentTarget.parentElement?.getBoundingClientRect().width;

    if (!drag || !width) {
      return;
    }
    const dx = event.clientX - drag.x;

    const time = stretch.from.getTime() + (dx / width) * length;

    setDrag({
      ...drag,
      dx,
      dy: event.clientY - drag.y,
      at: new Date(Math.round(time / DRAG_STEP_MS) * DRAG_STEP_MS),
    });
  };

  const drop = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag) {
      return;
    }
    if (moved) {
      const line = document
        .elementsFromPoint(event.clientX, event.clientY)
        .find((element) => element instanceof HTMLElement && element.dataset.device !== undefined);

      onMove?.((line as HTMLElement | undefined)?.dataset.device ?? stretch.deviceId, drag.at);
    }
    // Kept until the click that follows, so a drag doesn't open the job too.
    setTimeout(() => setDrag(undefined));
  };

  return (
    <button
      type="button"
      title={[jobTitle(source), jobSubtitle(source), until ? `${from} to ${until}` : from]
        .filter(Boolean)
        .join('\n')}
      className={cn(
        BLOCK,
        KINDS[kindOf(stretch)].className,
        isLate(stretch.job, now) && 'border-rose-500',
        carried && 'rounded-l-none border-l-0',
        onMove && 'cursor-grab select-none',
        moved && 'z-10 cursor-grabbing shadow-lg',
      )}
      style={{
        left: `${start}%`,
        width: `max(${end - start}%, ${narrow ? '0.75rem' : '4.5rem'})`,
        transform: moved ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined,
      }}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={() => setDrag(undefined)}
      onClick={() => !moved && onOpen()}
    >
      <span className="block truncate font-medium">
        {jobTitle(source)}
        {suffix(stretch, now)}
      </span>
      <span className="block truncate text-xs">
        {moved ? formatWhen(drag.at, timezone, now) : carried ? `From ${from}` : jobSubtitle(source)}
      </span>
    </button>
  );
}

/** The same jobs as a list per device, for a phone. */
export function ScheduleList({
  schedule,
  rows,
  canEdit,
  now,
  onOpen,
  onAssign,
  onAdd,
}: Omit<Props, 'onMove' | 'days' | 'onAdd'> & { onAdd: (row: BoardRow) => void }) {
  const time = (date: Date) => formatWhen(date, schedule.timezone, now);

  const entry = (
    key: string,
    kind: Kind,
    times: [string, string],
    title: string,
    detail: string,
    onClick: () => void,
    disabled = false,
  ) => (
    <li key={key}>
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={cn(
          'focus-visible:ring-ring grid min-h-14 w-full cursor-pointer grid-cols-[6.5rem_1fr] items-center gap-3 rounded-xl border-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:outline-none',
          KINDS[kind].className,
        )}
      >
        <span className="text-xs leading-relaxed">
          {times[0]}
          <br />
          {times[1]}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{title}</span>
          <span className="block truncate text-sm">{detail}</span>
        </span>
      </button>
    </li>
  );

  return (
    <div className="grid gap-3">
      {byLocation(rows).map(({ name, items }) => (
        <div key={name ?? 'all'} className="grid gap-3">
          {name && <h3 className="text-sm font-semibold">{name}</h3>}
          {items.map((row) => (
            <section key={row.id} className="bg-card grid gap-2 rounded-2xl p-3">
              <div className="flex min-h-11 items-center justify-between gap-2">
                <h4 className="min-w-0 truncate font-semibold">{row.name}</h4>
                {canEdit && (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Add job on ${row.name}`}
                    onClick={() => onAdd(row)}
                  >
                    Add
                  </Button>
                )}
              </div>
              {row.stretches.length + row.unassigned.length === 0 ? (
                <p className="text-muted-foreground text-sm">No jobs</p>
              ) : (
                <ul className="grid gap-2">
                  {[
                    ...row.stretches.map((stretch) => ({ at: stretch.from, stretch, item: undefined })),
                    ...row.unassigned.map((item) => ({ at: item.from, stretch: undefined, item })),
                  ]
                    .sort((a, b) => a.at.getTime() - b.at.getTime())
                    .map(({ stretch, item }) => {
                      if (stretch) {
                        const source = stretch.run ?? stretch.job;

                        let until = stretch.run ? 'Running' : '';

                        if (stretch.to) {
                          until = time(stretch.to);
                        }

                        return entry(
                          stretch.run?.id ?? stretch.job.id,
                          kindOf(stretch),
                          [time(stretch.from), until],
                          `${jobTitle(source)}${suffix(stretch, now)}`,
                          jobSubtitle(source),
                          () => onOpen(stretch),
                        );
                      }

                      return entry(
                        item.from.toISOString(),
                        'unassigned',
                        [time(item.from), item.running ? 'Running' : time(item.to)],
                        'Unassigned',
                        'Assign',
                        () => onAssign(row, item),
                        !canEdit,
                      );
                    })}
                </ul>
              )}
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}
