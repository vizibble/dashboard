import { PlusIcon } from '@phosphor-icons/react';
import { useCallback, useMemo } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DevicesTable } from '@/app/pages/devices/list/components/devices-table';
import { DeviceDialogs } from '@/app/pages/devices/shared/components/device-dialogs';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useFetchDevices, useFetchDeviceStatuses } from '@/app/pages/devices/shared/hooks/use-device-queries';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { ListStates } from '@/app/shared/components/layout/list-states';
import { ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { TableSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

export function DevicesListPage() {
  const { organisation } = useOrganisationContext();

  const { openCreate, can } = useDeviceActions();

  const { data: devices = [], isLoading, isFetching, isError, refetch } = useFetchDevices(organisation.id);

  const { data: statusList } = useFetchDeviceStatuses(organisation.id);

  const statusById = useMemo(
    () => new Map((statusList?.devices ?? []).map((status) => [status.id, status])),
    [statusList],
  );

  const { locationsById } = useLocationLookup();

  const getSearchText = useCallback(
    (device: Device) => [device.name, device.template_name, locationsById.get(device.location_id)?.name],
    [locationsById],
  );

  const {
    query: search,
    setQuery: setSearch,
    filtered: visibleDevices,
  } = useTextFilter(devices, getSearchText);

  const deviceSkeletonColumns = [
    { id: 'name', header: 'Name', skeletonClassName: 'w-32' },
    { id: 'status', header: 'Status', skeletonClassName: 'w-16' },
    { id: 'seen', header: 'Last reading', skeletonClassName: 'w-20' },
    { id: 'template', header: 'Template', skeletonClassName: 'w-24' },
    { id: 'location', header: 'Spot', skeletonClassName: 'w-28' },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-14 text-right',
      skeletonClassName: 'w-6 ml-auto',
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Machines"
        description="Machines, vehicles and spaces you monitor."
        actions={
          can.create && (
            <Button size="sm" onClick={() => openCreate()}>
              <PlusIcon /> Add machine
            </Button>
          )
        }
      />
      <ListView
        search={{ value: search, onChange: setSearch, placeholder: 'Search machines…' }}
        count={{ shown: visibleDevices.length, total: devices.length }}
        isRefetching={!isLoading && isFetching}
      >
        <ListStates
          noun="devices"
          isLoading={isLoading}
          isError={isError}
          isFetching={isFetching}
          onRetry={() => void refetch()}
          skeleton={<TableSkeleton columns={deviceSkeletonColumns} rowCount={6} />}
          total={devices.length}
          shown={visibleDevices.length}
          query={search}
          onClearQuery={() => setSearch('')}
          empty={{
            title: 'No machines yet',
            description: 'Add your first machine to start receiving its readings.',
            action: can.create && (
              <Button onClick={() => openCreate()}>
                <PlusIcon /> Add machine
              </Button>
            ),
          }}
        >
          <DevicesTable devices={visibleDevices} statusById={statusById} />
        </ListStates>
      </ListView>
      <DeviceDialogs />
    </PageContainer>
  );
}
