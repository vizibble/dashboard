import { PlusIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DevicesTable } from '@/app/pages/devices/list/components/devices-table';
import { DeviceDialogs } from '@/app/pages/devices/shared/components/device-dialogs';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { ListMessage, ListNoMatch, ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { TableSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

export function DevicesListPage() {
  const { organisation } = useOrganisationContext();

  const { openCreate, can } = useDeviceActions();

  const { data: devices = [], isLoading, isFetching, isError, refetch } = useFetchDevices(organisation.id);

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
    { id: 'template', header: 'Template', skeletonClassName: 'w-24' },
    { id: 'location', header: 'Spot', skeletonClassName: 'w-28' },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-24 text-right',
      skeletonClassName: 'w-6 ml-auto',
    },
  ];

  const content = getContent();

  function getContent() {
    if (isLoading) {
      return <TableSkeleton columns={deviceSkeletonColumns} rowCount={6} />;
    }

    if (isError) {
      return (
        <ListMessage>
          <ErrorState
            title="Could not load devices"
            message="We couldn't retrieve your devices. Please check your connection and try again."
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </ListMessage>
      );
    }

    if (devices.length === 0) {
      return (
        <ListMessage>
          <EmptyState
            title="No devices yet"
            description="Add your first device to start receiving its readings."
            action={
              can.create ? (
                <Button onClick={() => openCreate()}>
                  <PlusIcon /> Add device
                </Button>
              ) : undefined
            }
          />
        </ListMessage>
      );
    }

    if (visibleDevices.length === 0) {
      return <ListNoMatch query={search} onClear={() => setSearch('')} />;
    }

    return <DevicesTable devices={visibleDevices} />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Devices"
        description="Machines and sensors that send readings to your organisation."
        actions={
          can.create && (
            <Button size="sm" onClick={() => openCreate()}>
              <PlusIcon /> Add device
            </Button>
          )
        }
      />
      <ListView
        search={{ value: search, onChange: setSearch, placeholder: 'Search devices…' }}
        count={{ shown: visibleDevices.length, total: devices.length }}
        isRefetching={!isLoading && isFetching}
      >
        {content}
      </ListView>
      <DeviceDialogs />
    </PageContainer>
  );
}
