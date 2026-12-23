import { useParams } from 'react-router-dom';

import { DetailNotFound, DetailSkeleton } from '@/app/shared/components/layout/detail-not-found';
import { PageContainer } from '@/app/shared/components/layout/page-container';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { DeviceDialogs } from '@/app/pages/devices/shared/components/device-dialogs';
import { LocationDetails } from '@/app/pages/locations/detail/components/location-details';
import { LocationDialogs } from '@/app/pages/locations/shared/components/location-dialogs';
import { useFetchLocation } from '@/app/pages/locations/shared/hooks/use-location-queries';

export function LocationDetailPage() {
  const { organisation } = useOrganisationContext();

  const { locationId } = useParams();

  const {
    data: location,
    isPending,
    isError,
    error,
    refetch,
  } = useFetchLocation(organisation.id, locationId);

  if (isPending) {
    return <DetailSkeleton title="Location" back={{ to: '/locations', label: 'Locations' }} />;
  }

  if (isError || !location) {
    return (
      <DetailNotFound
        error={error}
        entity="Location"
        back={{ to: '/locations', label: 'Locations' }}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <PageContainer>
      <LocationDetails location={location} />
      <DashboardSection target={{ scope: 'location', locationId: location.id }} />
      <LocationDialogs />
      <DeviceDialogs />
    </PageContainer>
  );
}
