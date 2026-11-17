import { PlusIcon, SquaresFourIcon } from '@phosphor-icons/react';

import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import { Button } from '@/app/shared/components/ui/button';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

export function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="grid grid-flow-row-dense auto-rows-[9.5rem] grid-cols-12 gap-3">
        <Skeleton className="col-span-12 row-span-2 rounded-lg sm:col-span-6 lg:col-span-4" />
        <Skeleton className="col-span-12 row-span-2 rounded-lg sm:col-span-6 lg:col-span-4" />
        <Skeleton className="col-span-12 row-span-2 rounded-lg sm:col-span-6 lg:col-span-4" />
      </div>
    </div>
  );
}

export function DashboardsError() {
  return (
    <ErrorPanel
      title="Dashboards unavailable"
      message="We could not load your dashboards. Check your connection and try again."
    />
  );
}

export function NoDashboards({ canCreate, onCreate }: { canCreate: boolean; onCreate: () => void }) {
  return (
    <div className="bg-card rounded-lg border">
      <EmptyState
        icon={SquaresFourIcon}
        title="No dashboards yet"
        description={
          canCreate
            ? 'Create a dashboard to bring your device readings together in one place.'
            : 'No dashboards have been shared with you yet. Ask an administrator for access.'
        }
        action={
          canCreate ? (
            <Button size="sm" onClick={onCreate}>
              <PlusIcon aria-hidden="true" />
              Create dashboard
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}

export function EmptyDashboard({ canEdit, onAddWidget }: { canEdit: boolean; onAddWidget: () => void }) {
  return (
    <div className="bg-card rounded-lg border">
      <EmptyState
        icon={SquaresFourIcon}
        title="This dashboard is empty"
        description={
          canEdit ? 'Add a widget to start charting your device readings.' : 'No widgets have been added yet.'
        }
        action={
          canEdit ? (
            <Button size="sm" onClick={onAddWidget}>
              <PlusIcon aria-hidden="true" />
              Add widget
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
