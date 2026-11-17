import { useParams } from 'react-router-dom';

import { DetailNotFound } from '@/app/shared/components/layout/detail-not-found';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DashboardSection } from '@/app/pages/dashboards/shared/components/workspace/dashboard-workspace';
import { LocationDetails } from '@/app/pages/locations/detail/components/location-details';
import { LocationDialogs } from '@/app/pages/locations/shared/components/location-dialogs';
import { useFetchLocation } from '@/app/pages/locations/shared/hooks/use-location-queries';

export function LocationDetailPage() {
  const { organisation } = useOrganisationContext();

  const { locationId } = useParams();

  const { data: location, isPending, isError, refetch } = useFetchLocation(organisation.id, locationId);

  if (isPending) {
    return (
      <PageContainer>
        <PageHeader title="Location" back={{ to: '/locations', label: 'Locations' }} />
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
            <Skeleton className="h-36 w-full" />
          </div>
        </div>
      </PageContainer>
    );
  }

  if (isError || !location) {
    return (
      <DetailNotFound
        entity="Location"
        back={{ to: '/locations', label: 'Locations' }}
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <PageContainer>
      <LocationDetails location={location} />
      <DashboardSection target={{ scope: 'location', locationId: location.id }} title="Telemetry" />
      <LocationDialogs />
    </PageContainer>
  );
}
