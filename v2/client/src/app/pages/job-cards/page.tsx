import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { StopDialog } from '@/app/pages/activity/shared/components/stop-dialog';
import type { DetectedStop } from '@/app/pages/activity/shared/components/timeline';
import {
  useFetchActivities,
  useFetchActivitiesSince,
} from '@/app/pages/activity/shared/hooks/use-activity-queries';
import { DeviceCreateDialog } from '@/app/pages/devices/shared/components/device-create-dialog';
import { NEW_DEVICE } from '@/app/pages/devices/shared/components/new-device';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { ContinueDialog } from '@/app/pages/job-cards/components/continue-dialog';
import { DeviceDrawer } from '@/app/pages/job-cards/components/device-drawer';
import { DeviceTile } from '@/app/pages/job-cards/components/device-tile';
import { EndJobDialog } from '@/app/pages/job-cards/components/end-job-dialog';
import { JobCardItem } from '@/app/pages/job-cards/components/job-card-item';
import { JobDialog } from '@/app/pages/job-cards/components/job-dialog';
import { RejectDialog } from '@/app/pages/job-cards/components/reject-dialog';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import {
  useFetchDeviceContexts,
  useFetchJobCards,
} from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { type DeviceAction, deviceNow } from '@/app/pages/job-cards/shared/lib/device-now';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import { useFetchPickLists } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { SearchInput } from '@/app/shared/components/forms/search-input';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import { Button } from '@/app/shared/components/ui/button';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const VIEWS = [
  { id: 'devices', label: 'Devices' },
  { id: 'paused', label: 'Paused' },
  { id: 'history', label: 'History' },
] as const;

/** Filters above the tiles; a device with no signal counts as off. */
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'action', label: 'Needs action' },
  { id: 'running', label: 'Running' },
  { id: 'idle', label: 'Idle' },
  { id: 'off', label: 'Off' },
] as const;

const CHOICE =
  'text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring min-h-9 cursor-pointer rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none aria-pressed:shadow-sm';

/** The form open for a device. */
type Open = { deviceId: string; action: DeviceAction; job?: JobCard; remaining: number | null };

type Stopping = { deviceId: string; detected: DetectedStop };

export function JobCardsPage() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const [searchParams] = useSearchParams();

  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('devices');

  const [search, setSearch] = useState('');

  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');

  // Coming from a device's "Create job" button opens the form for that device.
  const linked = searchParams.get('deviceId');

  const [open, setOpen] = useState<Open | undefined>(
    linked ? { action: 'start', deviceId: linked, remaining: null } : undefined,
  );

  // The device shown in the drawer.
  const [selected, setSelected] = useState<string>();

  const [addingDevice, setAddingDevice] = useState(false);

  const [stopping, setStopping] = useState<Stopping>();

  const [continuing, setContinuing] = useState<JobCard>();

  const [rejecting, setRejecting] = useState<JobCard>();

  const deviceQuery = useFetchDevices(organisation.id);

  const cards = useFetchJobCards(organisation.id);

  const { data: lists } = useFetchPickLists(organisation.id);

  const { update } = useJobCardMutations(organisation.id);

  const devices = deviceQuery.data ?? [];

  const activities = useFetchActivities(
    organisation.id,
    devices.map((device) => device.id),
    { timeRange: 'today' },
  );

  const contexts = useFetchDeviceContexts(
    organisation.id,
    devices.map((device) => device.id),
  );

  const canEdit = can({ context: ['update'] });

  const all = cards.data ?? [];

  const runningOn = (deviceId: string) => all.find((card) => card.device_id === deviceId && !card.ended_at);

  const lastEndOn = (deviceId: string) =>
    all
      .flatMap((card) => (card.device_id === deviceId && card.ended_at ? [card.ended_at] : []))
      .sort((a, b) => b.getTime() - a.getTime())[0];

  const sinceStarts = useFetchActivitiesSince(
    organisation.id,
    devices.map((device) => ({ deviceId: device.id, from: runningOn(device.id)?.started_at })),
  );

  const tiles = devices.map(({ id, name }, index) => {
    const context = contexts[index];

    return {
      id,
      name,
      // A template without job details (a meter, a sensor) has nothing to enter.
      hasDetails: context?.data?.current.length !== 0,
      device: deviceNow({
        job: runningOn(id),
        activity: activities[index]?.data,
        sinceStart: sinceStarts[index]?.data,
        context: context?.data,
        now: context?.dataUpdatedAt ?? 0,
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

  const free = devices.filter((device) => !runningOn(device.id));

  // A job needs names to pick from; lists for stops and rejects don't count.
  const jobLists = lists?.filter((list) => list.in_use && list.recorded_on === 'device') ?? [];

  const needsLists = jobLists.length > 0 && jobLists.every(({ options }) => options.length === 0);

  const paused = all.filter((card) => card.paused);

  const patch = (card: JobCard, values: Parameters<typeof update.mutate>[0]['values'], done: string) =>
    update.mutate(
      { id: card.id, values },
      {
        onSuccess: () => toast({ variant: 'success', title: done }),
        onError: (cause) =>
          toast({ variant: 'destructive', title: "Couldn't save", description: getErrorMessage(cause) }),
      },
    );

  const openTile = tiles.find((tile) => tile.id === open?.deviceId);

  const close = () => setOpen(undefined);

  const current = tiles.find((tile) => tile.id === selected);

  const act = ({ id, device }: Tile, action: DeviceAction) => {
    if (action !== 'why') {
      setOpen({ action, deviceId: id, job: device.job, remaining: device.remaining });
    } else if (device.unexplained) {
      setStopping({ deviceId: id, detected: device.unexplained });
    }
  };

  let content = <LoadingState label="Loading" variant="inline" />;

  if (deviceQuery.isError || cards.isError) {
    content = (
      <EmptyState
        title="Couldn't load jobs"
        action={
          <Button onClick={() => void Promise.all([deviceQuery.refetch(), cards.refetch()])}>
            Try again
          </Button>
        }
      />
    );
  } else if (deviceQuery.data && cards.data && view === 'devices') {
    content =
      production.length === 0 ? (
        <EmptyState
          title={tiles.length === 0 ? 'No devices yet' : 'No devices with job details'}
          action={
            tiles.length === 0
              ? can(NEW_DEVICE.permission) && (
                  <Button onClick={() => setAddingDevice(true)}>Add device</Button>
                )
              : can({ template: ['update'] }) && (
                  <Button asChild>
                    <Link to="/templates">Set up a template</Link>
                  </Button>
                )
          }
        />
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Show devices" className="bg-muted flex flex-wrap rounded-3xl p-1">
              {FILTERS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={CHOICE}
                >
                  {label} <span className="font-semibold tabular-nums">{inFilter(id).length}</span>
                </button>
              ))}
            </div>
            {production.length > 6 && (
              <SearchInput
                size="compact"
                placeholder="Find a device"
                aria-label="Find a device"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onClear={() => setSearch('')}
                containerClassName="flex-none sm:max-w-72"
              />
            )}
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title={filter === 'action' && !search ? 'Nothing needs action' : 'No devices match'}
            />
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
              {shown.map((tile) => (
                <DeviceTile
                  key={tile.id}
                  name={tile.name}
                  device={tile.device}
                  canEdit={canEdit}
                  onOpen={() => setSelected(tile.id)}
                  onAction={(action) => act(tile, action)}
                />
              ))}
            </ul>
          )}
        </div>
      );
  } else if (deviceQuery.data && cards.data && view === 'paused') {
    content =
      paused.length === 0 ? (
        <EmptyState title="No paused jobs" />
      ) : (
        <ul className="bg-card divide-y rounded-2xl border px-4">
          {paused.map((card) => (
            <li key={card.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {[card.values.find((value) => value.starts_job)?.value, card.device_name]
                  .filter(Boolean)
                  .join(' on ')}
                {card.remaining !== null && (
                  <span className="text-muted-foreground">, {formatCount(card.remaining)} left</span>
                )}
              </span>
              {canEdit && (
                <Button variant="outline" className="border-border" onClick={() => setContinuing(card)}>
                  Continue
                </Button>
              )}
            </li>
          ))}
        </ul>
      );
  } else if (deviceQuery.data && cards.data) {
    const sorted = [...all].sort((a, b) => b.started_at.getTime() - a.started_at.getTime());

    content =
      sorted.length === 0 ? (
        <EmptyState title="No jobs yet" />
      ) : (
        <div className="grid gap-2">
          {sorted.map((card) => (
            <JobCardItem
              key={card.id}
              card={card}
              canEdit={canEdit}
              onAddRejects={() => setRejecting(card)}
            />
          ))}
        </div>
      );
  }

  return (
    <PageContainer size="wide">
      <PageHeader
        title="Jobs"
        actions={
          <div role="group" aria-label="View" className="bg-muted flex rounded-full p-1">
            {VIEWS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className={CHOICE}
              >
                {label}
                {id === 'paused' && paused.length > 0 && (
                  <span className="font-semibold tabular-nums"> {paused.length}</span>
                )}
              </button>
            ))}
          </div>
        }
      />
      {canEdit && view === 'devices' && needsLists && (
        <p className="text-muted-foreground text-sm">
          <Link to="/shifts-and-lists" className="text-foreground underline underline-offset-4">
            Add your operators and items
          </Link>{' '}
          once, then pick them for every job.
        </p>
      )}
      {content}

      {current && (
        <DeviceDrawer
          key={current.id}
          name={current.name}
          device={current.device}
          canEdit={canEdit}
          onAction={(action) => act(current, action)}
          onStop={(detected) => setStopping({ deviceId: current.id, detected })}
          onPause={() => {
            const { job, remaining } = current.device;

            if (job) {
              patch(job, { ended_at: new Date().toISOString(), paused: true, remaining }, 'Job paused');
            }
          }}
          onClose={() => setSelected(undefined)}
        />
      )}

      {canEdit && openTile && cards.data && (open?.action === 'start' || open?.action === 'change') && (
        <JobDialog
          deviceId={openTile.id}
          deviceName={openTile.name}
          job={runningOn(openTile.id)}
          lastEndedAt={lastEndOn(openTile.id)}
          onClose={close}
        />
      )}
      {open?.action === 'end' && open.job && <EndJobDialog card={open.job} onClose={close} />}
      {open?.action === 'rejects' && open.job && <RejectDialog job={open.job} onClose={close} />}
      {open?.action === 'move' && open.job && (
        <ContinueDialog job={open.job} remaining={open.remaining} devices={free} onClose={close} />
      )}
      {stopping && (
        <StopDialog
          deviceId={stopping.deviceId}
          stop={stopping.detected.stop ?? undefined}
          draft={stopping.detected}
          canDelete={can({ context: ['delete'] })}
          onClose={() => setStopping(undefined)}
        />
      )}
      {continuing && (
        <ContinueDialog
          job={continuing}
          remaining={continuing.remaining}
          devices={free}
          onClose={() => setContinuing(undefined)}
        />
      )}
      {addingDevice && (
        <DeviceCreateDialog open onClose={() => setAddingDevice(false)} onCreated={() => undefined} />
      )}
      {rejecting && <RejectDialog job={rejecting} onClose={() => setRejecting(undefined)} />}
    </PageContainer>
  );
}
