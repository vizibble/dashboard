import { ParameterLabel } from '@/app/pages/templates/shared/components/parameter-label';
import { DATA_TYPE_LABELS } from '@/app/pages/templates/shared/lib/parameters';
import type { TemplateParameter } from '@/app/pages/templates/shared/types';
import { DataTable, type DataTableColumn } from '@/app/shared/components/data-table';
import { Badge } from '@/app/shared/components/ui/badge';
import { PencilSimpleIcon, SlidersHorizontalIcon, TrashIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { DeviceListSection } from '@/app/pages/devices/shared/components/device-list-section';
import { useFetchFilteredDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';

import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';
import type { Template } from '@/app/pages/templates/shared/types';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { Button } from '@/app/shared/components/ui/button';

const PARAMETER_COLUMNS: DataTableColumn<TemplateParameter>[] = [
  {
    id: 'parameter',
    header: 'Parameter',
    cell: (parameter) => (
      <ParameterLabel label={parameter.label} symbol={parameter.symbol} unit={parameter.unit} />
    ),
  },
  {
    id: 'key',
    header: 'Telemetry key',
    className: 'font-mono text-xs text-muted-foreground',
    cell: (parameter) => parameter.key,
  },
  {
    id: 'type',
    header: 'Type',
    className: 'w-28',
    cell: (parameter) => (
      <Badge variant="outline" className="text-xs font-normal">
        {DATA_TYPE_LABELS[parameter.data_type]}
      </Badge>
    ),
  },
];

export function TemplateDetails({ template }: { template: Template }) {
  const { openEdit, openDelete, openParameters, can } = useTemplateActions();

  const menu: PageMenuItem[] = [];

  if (can.update) {
    menu.push({
      label: 'Edit details',
      icon: PencilSimpleIcon,
      onSelect: () => openEdit(template.id),
    });
  }
  if (can.delete) {
    menu.push({
      label: 'Delete',
      icon: TrashIcon,
      destructive: true,
      onSelect: () => openDelete(template.id),
    });
  }

  return (
    <>
      <PageHeader
        back={{ to: '/templates', label: 'Templates' }}
        title={template.name}
        description={template.description ?? undefined}
        menu={menu}
        actions={
          can.update && (
            <Button size="sm" onClick={() => openParameters(template.id)}>
              <SlidersHorizontalIcon /> Edit parameters
            </Button>
          )
        }
      />

      <FormView>
        <FormSection title={`Parameters (${template.parameters.length})`} columns={1}>
          {template.parameters.length === 0 ? (
            <EmptyState
              title="No parameters yet"
              description="Add the readings and metrics that devices associated with this template report."
              action={
                can.update ? (
                  <Button size="sm" onClick={() => openParameters(template.id)}>
                    Add parameters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="border-border bg-card overflow-hidden rounded-lg border shadow-xs">
              <DataTable
                columns={PARAMETER_COLUMNS}
                rows={template.parameters}
                getRowId={(parameter) => parameter.id}
              />
            </div>
          )}
        </FormSection>
      </FormView>

      <TemplateDevicesSection templateId={template.id} />
    </>
  );
}

/** Devices built from this template, each labelled with the spot it sits in. */
function TemplateDevicesSection({ templateId }: { templateId: string }) {
  const { organisation } = useOrganisationContext();

  const {
    data: devices = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useFetchFilteredDevices(organisation.id, { template_id: templateId });

  const { getPathLabel } = useLocationLookup();

  const getSpotPath = useCallback((device: Device) => getPathLabel(device.location_id), [getPathLabel]);

  return (
    <DeviceListSection
      devices={devices}
      isPending={isPending}
      isError={isError}
      isFetching={isFetching}
      onRetry={() => void refetch()}
      getSubtitle={getSpotPath}
      empty={{
        title: 'No devices use this template',
        description: 'Devices registered with this template will appear here.',
      }}
    />
  );
}
