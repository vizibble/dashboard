import { PlusIcon } from '@phosphor-icons/react';
import { Link, useParams } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { DeviceConnectionSection } from '@/app/pages/devices/detail/components/device-connection-section';
import { DeviceContextSection } from '@/app/pages/devices/detail/components/device-context-section';
import { DeviceDetails } from '@/app/pages/devices/detail/components/device-details';
import { DeviceDialogs } from '@/app/pages/devices/shared/components/device-dialogs';
import { useFetchDevice } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { DetailNotFound, DetailSkeleton } from '@/app/shared/components/layout/detail-not-found';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { Button } from '@/app/shared/components/ui/button';

const BACK = { to: '/devices', label: 'Machines' };

export function DeviceDetailPage() {
  const { organisation } = useOrganisationContext();

  const { deviceId } = useParams();

  const { data: device, isPending, isError, error, refetch } = useFetchDevice(organisation.id, deviceId);

  if (isPending) {
    return <DetailSkeleton title="Machine" back={BACK} />;
  }

  if (isError || !device) {
    return <DetailNotFound error={error} entity="Machine" back={BACK} onRetry={() => void refetch()} />;
  }

  return (
    <PageContainer>
      <div className="flex justify-end">
        <Button asChild>
          <Link to={`/job-cards?deviceId=${encodeURIComponent(device.id)}`}>
            <PlusIcon /> Create job
          </Link>
        </Button>
      </div>
      <DeviceDetails device={device} />
      <DeviceContextSection deviceId={device.id} />
      <DashboardSection target={{ scope: 'device', deviceId: device.id }} title="Dashboard" />
      <DeviceConnectionSection device={device} />
      <DeviceDialogs />
    </PageContainer>
  );
}
