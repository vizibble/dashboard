import type { Job } from '@vizibble/shared/jobs';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { StopDialog } from '@/app/pages/activity/shared/components/stop-dialog';
import type { DetectedStop } from '@/app/pages/activity/shared/components/timeline';
import { useFetchActivities } from '@/app/pages/activity/shared/hooks/use-activity-queries';
import { STATE_LABELS } from '@/app/pages/activity/shared/lib/format';
import { DeviceCreateDialog } from '@/app/pages/devices/shared/components/device-create-dialog';
import { NEW_DEVICE } from '@/app/pages/devices/shared/components/new-device';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { DeviceDrawer } from '@/app/pages/jobs/components/device-drawer';
import { DeviceTile } from '@/app/pages/jobs/components/device-tile';
import { JobDialog, type JobTarget } from '@/app/pages/jobs/components/job-dialog';
import { JobsDialog } from '@/app/pages/jobs/components/jobs-dialog';
import { MoveDialog } from '@/app/pages/jobs/components/move-dialog';
import { RejectDialog } from '@/app/pages/jobs/components/reject-dialog';
import { Schedule } from '@/app/pages/jobs/components/schedule';
import { useJobActions } from '@/app/pages/jobs/shared/hooks/use-job-actions';
import {
  useFetchDeviceContexts,
  useFetchJobs,
  useFetchJobSchedule,
  useJobsMade,
} from '@/app/pages/jobs/shared/hooks/use-job-queries';
import { type DeviceAction, deviceNow } from '@/app/pages/jobs/shared/lib/device-now';
import { openRun, stretchesOf } from '@/app/pages/jobs/shared/lib/job';
import { isEntered } from '@/app/pages/jobs/shared/lib/job-fields';
import { entered, initialValues } from '@/app/pages/jobs/shared/lib/job-form';
import { unassignedOf } from '@/app/pages/jobs/shared/lib/schedule';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { useFetchPickLists } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { SearchInput } from '@/app/shared/components/forms/search-input';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import { Button } from '@/app/shared/components/ui/button';
import { useNow } from '@/app/shared/hooks/use-now';
import { toastError } from '@/app/shared/hooks/use-toast';

const VIEWS = [
  { id: 'live', label: 'Live' },
  { id: 'schedule', label: 'Schedule' },
] as const;

/** Filters above the tiles; a device with no signal counts as off. */
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'action', label: 'Needs action' },
  { id: 'running', label: 'Running' },
  { id: 'idle', label: 'Idle' },
  { id: 'off', label: 'Off' },
] as const;

const DAY_MS = 24 * 60 * 60_000;

const CHOICE =
  'text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring min-h-9 cursor-pointer rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none aria-pressed:shadow-sm pointer-coarse:min-h-11';

/** `known` are the jobs of the day it was opened from, which the Live list may not have. */
type Open = { target: JobTarget; known: Job[] };

type Stopping = { deviceId: string; detected: DetectedStop };

export function JobsPage() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const now = useNow();

  const [searchParams, setSearchParams] = useSearchParams();

  const view = searchParams.get('view') === 'schedule' ? 'schedule' : 'live';

  // Coming from a device's "Create job" button opens the form for that device.
  const linked = searchParams.get('deviceId');

  const [search, setSearch] = useState('');

  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');

  const [open, setOpen] = useState<Open>();

  // The device shown in the drawer.
  const [selected, setSelected] = useState<string>();

  const [addingJobs, setAddingJobs] = useState(false);

  const [addingDevice, setAddingDevice] = useState(false);

  const [stopping, setStopping] = useState<Stopping>();

  const [moving, setMoving] = useState<Job>();

  const [rejecting, setRejecting] = useState<Job>();

  const deviceQuery = useFetchDevices(organisation.id);

  const jobQuery = useFetchJobs(organisation.id);

  const { data: today } = useFetchJobSchedule(organisation.id, { days: 1 });

  const { data: lists } = useFetchPickLists(organisation.id);

  const { locationsById } = useLocationLookup();

  const jobs = jobQuery.data ?? [];

  const actions = useJobActions(jobs);

  const devices = deviceQuery.data ?? [];

  const deviceIds = devices.map((device) => device.id);

  const activities = useFetchActivities(organisation.id, deviceIds, { timeRange: 'today' });

  const contexts = useFetchDeviceContexts(organisation.id, deviceIds);

  const made = useJobsMade(
    organisation.id,
    jobs.filter((job) => job.status === 'running'),
  );

  const canEdit = can({ context: ['update'] });

  const stretches = stretchesOf(jobs);

  const tiles = devices.map(({ id, name, location_id: locationId }, index) => {
    const context = contexts[index];

    const activity = activities[index]?.data;

    const own = jobs.filter(
      (job) => job.device_id === id || (job.status !== 'planned' && job.runs.at(-1)?.device_id === id),
    );

    // Since it began to work after its last job.
    const unassigned = activity?.has_rule
      ? unassignedOf(
          activity,
          stretches.filter((stretch) => stretch.deviceId === id),
        ).find((item) => item.running)
      : undefined;

    const running = own.find((job) => openRun(job));

    const total = running && made.get(running.id);

    return {
      id,
      name,
      locationId,
      locationName: locationsById.get(locationId)?.name ?? '',
      // A template without job details (a meter, a sensor) has nothing to enter.
      hasDetails: context?.data?.current.length !== 0,
      keys: context?.data?.current ?? [],
      unassigned,
      device: deviceNow({
        jobs: own,
        activity,
        made: total === undefined ? null : Math.floor(total),
        context: context?.data,
        unassigned: unassigned !== undefined,
        now,
      }),
    };
  });

  type Tile = (typeof tiles)[number];

  const production = tiles.filter((tile) => tile.hasDetails || tile.device.job);

  const inFilter = (id: typeof filter) =>
    production.filter(
      ({ device }) => id === 'all' || (id === 'action' ? device.needsAction : (device.state ?? 'off') === id),
    );

  const shown = inFilter(filter).filter((tile) =>
    tile.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const groups = [...Map.groupBy(shown, (tile) => tile.locationName)];

  // A job needs names to pick from; lists for stops and rejects don't count.
  const jobLists = lists?.filter((list) => list.in_use && list.recorded_on === 'device') ?? [];

  const needsLists = jobLists.length > 0 && jobLists.every(({ options }) => options.length === 0);

  // The likely starts of a job, by the organisation's own shifts.
  const shift = today?.shifts.find((item) => item.from <= now && now < item.to);

  const firstShift = today?.shifts[0];

  const nextShift =
    today?.shifts.find((item) => item.from > now)?.from ??
    (firstShift && new Date(firstShift.from.getTime() + DAY_MS));

  const moments = today
    ? [
        shift ? { label: 'Shift start', at: shift.from } : { label: 'Day start', at: today.from },
        nextShift ? { label: 'Next shift', at: nextShift } : { label: 'Next day', at: today.to },
      ]
    : [];

  const openForm = (target: JobTarget, known: Job[] = []) => setOpen({ target, known });

  const newJob = (tile: Tile) =>
    openForm({ deviceId: tile.id, deviceName: tile.name, from: tile.unassigned?.from });

  /** One tap: resumes, starts what is planned, or makes the last job again. */
  const begin = async (tile: Tile) => {
    const { upcoming, unassigned } = tile.device;

    if (!upcoming) {
      return newJob(tile);
    }
    if (upcoming.status === 'planned' || upcoming.status === 'paused') {
      await actions.start(upcoming, tile.id);

      return;
    }
    const keys = tile.keys.filter(isEntered);

    const values = entered(initialValues(keys, upcoming.values, lists ?? [])).filter(
      ({ value }) => value !== null,
    );

    // A name that left its list, or a detail now required, has to be chosen first.
    if (!keys.some((key) => key.starts_job && values.some((value) => value.key === key.key))) {
      return newJob(tile);
    }
    try {
      await actions.add([
        {
          device_id: tile.id,
          values,
          starts_at: unassigned ? tile.unassigned?.from.toISOString() : undefined,
        },
      ]);
    } catch (cause) {
      toastError("Couldn't start the job", cause);
    }
  };

  const act = (tile: Tile, action: DeviceAction) => {
    const { job, run, unexplained } = tile.device;

    if (action === 'new') {
      newJob(tile);
    } else if (action === 'begin') {
      void begin(tile);
    } else if (action === 'why' && unexplained) {
      setStopping({ deviceId: tile.id, detected: unexplained });
    } else if (job && run) {
      if (action === 'edit') {
        openForm({ deviceId: tile.id, deviceName: tile.name, job, run });
      } else if (action === 'move') {
        setMoving(job);
      } else if (action === 'rejects') {
        setRejecting(job);
      } else {
        void actions.end(job, run, action === 'pause');
      }
    }
  };

  const current = tiles.find((tile) => tile.id === selected);

  const linkedTile = linked && !open ? tiles.find((tile) => tile.id === linked) : undefined;

  const form: Open | undefined =
    open ??
    (linkedTile && {
      target: { deviceId: linkedTile.id, deviceName: linkedTile.name, from: linkedTile.unassigned?.from },
      known: [],
    });

  const formTile = tiles.find((tile) => tile.id === form?.target.deviceId);

  const closeForm = () => {
    setOpen(undefined);
    if (linked) {
      setSearchParams(
        (previous) => {
          previous.delete('deviceId');

          return previous;
        },
        { replace: true },
      );
    }
  };

  const knownStretches = form
    ? stretchesOf([...new Map([...jobs, ...form.known].map((job) => [job.id, job])).values()])
    : [];

  const rejectRun = rejecting && openRun(rejecting);

  const ready = Boolean(deviceQuery.data && jobQuery.data);

  let content = <LoadingState label="Loading" variant="inline" />;

  if (deviceQuery.isError || jobQuery.isError) {
    content = (
      <EmptyState
        title="Couldn't load jobs"
        action={
          <Button onClick={() => void Promise.all([deviceQuery.refetch(), jobQuery.refetch()])}>
            Try again
          </Button>
        }
      />
    );
  } else if (ready && production.length === 0) {
    content = (
      <EmptyState
        title={tiles.length === 0 ? 'No devices yet' : 'No devices with job details'}
        action={
          tiles.length === 0
            ? can(NEW_DEVICE.permission) && <Button onClick={() => setAddingDevice(true)}>Add device</Button>
            : can({ template: ['update'] }) && (
                <Button asChild>
                  <Link to="/templates">Set up a template</Link>
                </Button>
              )
        }
      />
    );
  } else if (ready && view === 'schedule') {
    content = (
      <Schedule devices={production} canEdit={canEdit} actions={actions} now={now} onOpen={openForm} />
    );
  } else if (ready) {
    content = (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Show devices"
            className="bg-muted flex max-w-full scrollbar-none overflow-x-auto rounded-full p-1"
          >
            {FILTERS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`${CHOICE} shrink-0 whitespace-nowrap`}
              >
                {label} <span className="font-semibold tabular-nums">{inFilter(id).length}</span>
              </button>
            ))}
          </div>
          {production.length > 6 && (
            <SearchInput
              size="compact"
              placeholder="Search devices"
              aria-label="Search devices"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => setSearch('')}
              containerClassName="flex-none sm:max-w-72"
            />
          )}
        </div>

        {shown.length === 0 ? (
          <EmptyState title={filter === 'action' && !search ? 'Nothing needs action' : 'No results'} />
        ) : (
          groups.map(([name, items]) => (
            <section key={name} className="grid gap-3">
              {groups.length > 1 && <h2 className="text-sm font-semibold">{name}</h2>}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
                {items.map((tile) => (
                  <DeviceTile
                    key={tile.id}
                    name={tile.name}
                    device={tile.device}
                    canEdit={canEdit}
                    isPending={actions.isPending}
                    timezone={today?.timezone}
                    now={now}
                    onOpen={() => setSelected(tile.id)}
                    onAction={(action) => act(tile, action)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    );
  }

  return (
    <PageContainer size="wide">
      <PageHeader
        title="Jobs"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="View" className="bg-muted flex rounded-full p-1">
              {VIEWS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  onClick={() => setSearchParams(id === 'live' ? {} : { view: id }, { replace: true })}
                  className={CHOICE}
                >
                  {label}
                </button>
              ))}
            </div>
            {canEdit && production.length > 0 && lists && (
              <Button onClick={() => setAddingJobs(true)}>Add jobs</Button>
            )}
          </div>
        }
      />
      {canEdit && needsLists && (
        <p className="text-muted-foreground text-sm">
          No items or operators yet.{' '}
          <Link to="/shifts-and-lists" className="text-foreground underline underline-offset-4">
            Add them
          </Link>
        </p>
      )}
      {content}

      {current && (
        <DeviceDrawer
          key={current.id}
          name={current.name}
          device={current.device}
          canEdit={canEdit}
          isPending={actions.isPending}
          timezone={today?.timezone}
          now={now}
          onAction={(action) => act(current, action)}
          onStop={(detected) => setStopping({ deviceId: current.id, detected })}
          onBegin={(job) => void actions.start(job, current.id)}
          onClose={() => setSelected(undefined)}
        />
      )}

      {canEdit && form && ready && (
        <JobDialog
          key={`${form.target.deviceId}-${form.target.run?.id ?? form.target.job?.id ?? 'new'}`}
          target={form.target}
          last={formTile?.device.last}
          moments={[
            ...(formTile?.unassigned ? [{ label: 'Machine start', at: formTile.unassigned.from }] : []),
            ...moments,
          ]}
          stretches={knownStretches}
          actions={actions}
          timezone={today?.timezone}
          now={now}
          onClose={closeForm}
        />
      )}
      {addingJobs && lists && (
        <JobsDialog
          devices={production.map((tile) => ({
            ...tile,
            last: tile.device.last,
            state: tile.unassigned
              ? 'Unassigned'
              : tile.device.state
                ? STATE_LABELS[tile.device.state]
                : 'No signal',
          }))}
          lists={lists}
          moments={moments}
          stretches={stretches}
          actions={actions}
          timezone={today?.timezone}
          now={now}
          onClose={() => setAddingJobs(false)}
        />
      )}
      {moving && (
        <MoveDialog
          job={moving}
          devices={production.filter((tile) => !tile.device.job)}
          actions={actions}
          onClose={() => setMoving(undefined)}
        />
      )}
      {rejectRun && <RejectDialog run={rejectRun} onClose={() => setRejecting(undefined)} />}
      {stopping && (
        <StopDialog
          deviceId={stopping.deviceId}
          stop={stopping.detected.stop ?? undefined}
          draft={stopping.detected}
          canDelete={can({ context: ['delete'] })}
          onClose={() => setStopping(undefined)}
        />
      )}
      {addingDevice && (
        <DeviceCreateDialog open onClose={() => setAddingDevice(false)} onCreated={() => undefined} />
      )}
    </PageContainer>
  );
}
