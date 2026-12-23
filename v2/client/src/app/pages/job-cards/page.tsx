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
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { ContinueDialog } from '@/app/pages/job-cards/components/continue-dialog';
import { EndJobDialog } from '@/app/pages/job-cards/components/end-job-dialog';
import { JobCardItem } from '@/app/pages/job-cards/components/job-card-item';
import { JobDialog } from '@/app/pages/job-cards/components/job-dialog';
import { MachineDrawer } from '@/app/pages/job-cards/components/machine-drawer';
import { MachineTile } from '@/app/pages/job-cards/components/machine-tile';
import { RejectDialog } from '@/app/pages/job-cards/components/reject-dialog';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import {
  useFetchDeviceContexts,
  useFetchJobCards,
} from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { formatCount, namesDuring } from '@/app/pages/job-cards/shared/lib/job';
import { type MachineAction, machineNow } from '@/app/pages/job-cards/shared/lib/machine';
import { useFetchPickLists } from '@/app/pages/production-setup/shared/hooks/use-lists';
import { useFetchStopReasons } from '@/app/pages/production-setup/shared/hooks/use-stop-reason-queries';
import { SearchInput } from '@/app/shared/components/forms/search-input';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import { Button } from '@/app/shared/components/ui/button';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

const VIEWS = [
  { id: 'machines', label: 'Machines' },
  { id: 'paused', label: 'Paused' },
  { id: 'history', label: 'History' },
] as const;

/** Filters above the tiles; a machine with no signal counts as off. */
const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'action', label: 'Needs action' },
  { id: 'running', label: 'Running' },
  { id: 'idle', label: 'Idle' },
  { id: 'off', label: 'Off' },
] as const;

const CHOICE =
  'text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring min-h-9 cursor-pointer rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none aria-pressed:shadow-sm';

/** The form open for a machine. */
type Open = { deviceId: string; action: MachineAction; job?: JobCard; remaining: number | null };

type Stopping = { deviceId: string; detected: DetectedStop };

export function JobCardsPage() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const [searchParams] = useSearchParams();

  const [view, setView] = useState<(typeof VIEWS)[number]['id']>('machines');

  const [search, setSearch] = useState('');

  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');

  // Coming from a device's "Create job" button opens the form for that device.
  const linked = searchParams.get('deviceId');

  const [open, setOpen] = useState<Open | undefined>(
    linked ? { action: 'start', deviceId: linked, remaining: null } : undefined,
  );

  // The machine shown in the drawer.
  const [selected, setSelected] = useState<string>();

  const [stopping, setStopping] = useState<Stopping>();

  const [continuing, setContinuing] = useState<JobCard>();

  const [rejecting, setRejecting] = useState<JobCard>();

  const devices = useFetchDevices(organisation.id);

  const cards = useFetchJobCards(organisation.id);

  const { data: reasons = [] } = useFetchStopReasons(organisation.id);

  const { data: lists } = useFetchPickLists(organisation.id);

  const { update } = useJobCardMutations(organisation.id);

  const machines = devices.data ?? [];

  const activities = useFetchActivities(
    organisation.id,
    machines.map((machine) => machine.id),
    { timeRange: 'today' },
  );

  const contexts = useFetchDeviceContexts(
    organisation.id,
    machines.map((machine) => machine.id),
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
    machines.map((machine) => ({ deviceId: machine.id, from: runningOn(machine.id)?.started_at })),
  );

  const tiles = machines.map(({ id, name }, index) => {
    const context = contexts[index];

    return {
      id,
      name,
      // A template without job details (a meter, a sensor) has nothing to enter.
      hasDetails: context?.data?.current.length !== 0,
      machine: machineNow({
        job: runningOn(id),
        activity: activities[index]?.data,
        sinceStart: sinceStarts[index]?.data,
        context: context?.data,
        now: context?.dataUpdatedAt ?? 0,
      }),
    };
  });

  type Tile = (typeof tiles)[number];

  const production = tiles.filter((tile) => tile.hasDetails || tile.machine.job);

  const inFilter = (id: typeof filter) =>
    production.filter(
      ({ machine }) =>
        id === 'all' || (id === 'action' ? machine.needsAction : (machine.state ?? 'off') === id),
    );

  const shown = inFilter(filter).filter((tile) =>
    tile.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const free = machines.filter((machine) => !runningOn(machine.id));

  const paused = all.filter((card) => card.paused);

  const rejectReasons = [
    ...new Set(all.flatMap((card) => card.rejects.flatMap((entry) => (entry.reason ? [entry.reason] : [])))),
  ];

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

  const act = ({ id, machine }: Tile, action: MachineAction) => {
    if (action !== 'why') {
      setOpen({ action, deviceId: id, job: machine.job, remaining: machine.remaining });
    } else if (machine.unexplained) {
      setStopping({ deviceId: id, detected: machine.unexplained });
    }
  };

  let content = <LoadingState label="Loading" variant="inline" />;

  if (devices.isError || cards.isError) {
    content = (
      <EmptyState
        title="Couldn't load the shop floor"
        action={
          <Button onClick={() => void Promise.all([devices.refetch(), cards.refetch()])}>Try again</Button>
        }
      />
    );
  } else if (devices.data && cards.data && view === 'machines') {
    content =
      production.length === 0 ? (
        <EmptyState
          title={tiles.length === 0 ? 'No machines yet' : 'No machines with job details'}
          action={
            <Button asChild>
              {tiles.length === 0 ? (
                <Link to="/devices">Add machine</Link>
              ) : (
                <Link to="/templates">Set up a template</Link>
              )}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="Show machines" className="bg-muted flex flex-wrap rounded-3xl p-1">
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
                placeholder="Find a machine"
                aria-label="Find a machine"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onClear={() => setSearch('')}
                containerClassName="flex-none sm:max-w-72"
              />
            )}
          </div>

          {shown.length === 0 ? (
            <EmptyState
              title={filter === 'action' && !search ? 'Nothing needs action' : 'No machines match'}
            />
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-4">
              {shown.map((tile) => (
                <MachineTile
                  key={tile.id}
                  name={tile.name}
                  machine={tile.machine}
                  canEdit={canEdit}
                  onOpen={() => setSelected(tile.id)}
                  onAction={(action) => act(tile, action)}
                />
              ))}
            </ul>
          )}
        </div>
      );
  } else if (devices.data && cards.data && view === 'paused') {
    content =
      paused.length === 0 ? (
        <EmptyState title="No paused jobs" />
      ) : (
        <ul className="bg-card divide-y rounded-2xl border px-4">
          {paused.map((card) => (
            <li key={card.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span>
                {[namesDuring(card, 'item').at(-1)?.value, card.device_name].filter(Boolean).join(' on ')}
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
  } else if (devices.data && cards.data) {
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
        title="Shop floor"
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
      {canEdit && view === 'machines' && lists?.every((entry) => entry.options.length === 0) && (
        <p className="text-muted-foreground text-sm">
          <Link to="/production-setup" className="text-foreground underline underline-offset-4">
            Add your operators and items
          </Link>{' '}
          once, then pick them for every job.
        </p>
      )}
      {content}

      {current && (
        <MachineDrawer
          key={current.id}
          name={current.name}
          machine={current.machine}
          canEdit={canEdit}
          onAction={(action) => act(current, action)}
          onStop={(detected) => setStopping({ deviceId: current.id, detected })}
          onPause={() => {
            const { job, remaining } = current.machine;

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
      {open?.action === 'end' && open.job && (
        <EndJobDialog card={open.job} reasons={rejectReasons} onClose={close} />
      )}
      {open?.action === 'rejects' && open.job && (
        <RejectDialog job={open.job} reasons={rejectReasons} onClose={close} />
      )}
      {open?.action === 'move' && open.job && (
        <ContinueDialog job={open.job} remaining={open.remaining} machines={free} onClose={close} />
      )}
      {stopping && (
        <StopDialog
          deviceId={stopping.deviceId}
          reasons={reasons}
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
          machines={free}
          onClose={() => setContinuing(undefined)}
        />
      )}
      {rejecting && (
        <RejectDialog job={rejecting} reasons={rejectReasons} onClose={() => setRejecting(undefined)} />
      )}
    </PageContainer>
  );
}
