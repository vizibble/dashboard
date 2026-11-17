import { useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { DeviceDetails } from '@/app/pages/devices/detail/components/device-details';
import { DeviceDialogs } from '@/app/pages/devices/shared/components/device-dialogs';
import { useFetchDevice } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { DetailNotFound } from '@/app/shared/components/layout/detail-not-found';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

const BACK = { to: '/devices', label: 'Devices' };

export function DeviceDetailPage() {
  const { organisation } = useOrganisationContext();

  const { deviceId } = useParams();

  const { data: device, isPending, isError, refetch } = useFetchDevice(organisation.id, deviceId);

  if (isPending) {
    return (
      <PageContainer>
        <PageHeader title="Device" back={BACK} />
        <div className="bg-card space-y-6 rounded-lg border p-6">
          <div className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
          <div className="pt-4">
            <Skeleton className="h-32 w-full" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (isError || !device) {
    return <DetailNotFound entity="Device" back={BACK} onRetry={() => void refetch()} />;
  }

  return (
    <PageContainer>
      <DeviceDetails device={device} />
      <DashboardSection target={{ scope: 'device', deviceId: device.id }} title="Telemetry" />
      <DeviceDialogs />
    </PageContainer>
  );
}
