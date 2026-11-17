import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DeviceListSection } from '@/app/pages/devices/shared/components/device-list-section';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useFetchFilteredDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import type { Device } from '@/app/pages/devices/shared/types';

const getTemplateName = (device: Device) => device.template_name;

export function LocationDevicesSection({ locationId }: { locationId: string }) {
  const { organisation } = useOrganisationContext();

  const { can } = useDeviceActions();

  const {
    data: devices = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useFetchFilteredDevices(organisation.id, { location_id: locationId });

  return (
    <DeviceListSection
      devices={devices}
      isPending={isPending}
      isError={isError}
      isFetching={isFetching}
      onRetry={() => void refetch()}
      getSubtitle={getTemplateName}
      empty={{
        title: 'No devices in this spot',
        description: 'Devices installed here will appear in this list.',
      }}
      createHref={can.create ? `/devices?action=create&id=${encodeURIComponent(locationId)}` : undefined}
    />
  );
}
