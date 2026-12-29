import { PencilSimpleIcon, SlidersHorizontalIcon, TrashIcon } from '@phosphor-icons/react';
import { useCallback, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermission } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { DeviceCreateDialog } from '@/app/pages/devices/shared/components/device-create-dialog';
import { DeviceListSection } from '@/app/pages/devices/shared/components/device-list-section';
import { NEW_DEVICE } from '@/app/pages/devices/shared/components/new-device';
import { useFetchFilteredDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { ParameterLabel } from '@/app/pages/templates/shared/components/parameter-label';
import { useTemplateActions } from '@/app/pages/templates/shared/hooks/use-template-actions';
import {
  DATA_TYPE_LABELS,
  describeRunRule,
  DETAIL_GROUPS,
} from '@/app/pages/templates/shared/lib/parameters';
import type { Template, TemplateParameter } from '@/app/pages/templates/shared/types';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { Button } from '@/app/shared/components/ui/button';

const NAME_COLUMN: DataTableColumn<TemplateParameter> = {
  id: 'parameter',
  header: 'Name',
  cell: (parameter) => (
    <ParameterLabel label={parameter.label} symbol={parameter.symbol} unit={parameter.unit} />
  ),
};

/** Never last: it is hidden on phones, and the last cell rounds the row's corners. */
const TYPE_COLUMN: DataTableColumn<TemplateParameter> = {
  id: 'type',
  header: 'Type',
  className: 'w-36 text-muted-foreground max-sm:hidden',
  cell: (parameter) => DATA_TYPE_LABELS[parameter.data_type],
};

const SENT_COLUMNS: DataTableColumn<TemplateParameter>[] = [
  NAME_COLUMN,
  TYPE_COLUMN,
  {
    id: 'key',
    header: 'Device key',
    className: 'w-2/5',
    cell: (parameter) => (
      <span className="text-muted-foreground font-mono text-xs break-all">{parameter.key}</span>
    ),
  },
];

/** What the team fills in. Only job details can also come from the device, by their key. */
const DETAIL_COLUMNS: DataTableColumn<TemplateParameter>[] = [
  NAME_COLUMN,
  TYPE_COLUMN,
  {
    id: 'required',
    header: 'Required',
    className: 'w-28',
    cell: (parameter) => (parameter.required ? 'Yes' : <span className="text-muted-foreground">No</span>),
  },
];

const CALCULATED_COLUMNS: DataTableColumn<TemplateParameter>[] = [
  NAME_COLUMN,
  TYPE_COLUMN,
  {
    id: 'formula',
    header: 'Formula',
    className: 'w-2/5',
    cell: (parameter) => (
      <span className="text-muted-foreground font-mono text-xs break-all">{parameter.formula}</span>
    ),
  },
];

/** What the template is, when its devices count as running, its fields, and the devices using it. */
export function TemplateDetails({ template }: { template: Template }) {
  const { openEdit, openDelete, openParameters, openRule, can } = useTemplateActions();

  const readings = template.parameters.filter((parameter) => parameter.kind === 'reading');

  const details = DETAIL_GROUPS.map(({ recordedOn, title }) => ({
    title,
    columns: recordedOn === 'device' ? [...DETAIL_COLUMNS, ...SENT_COLUMNS.slice(-1)] : DETAIL_COLUMNS,
    fields: template.parameters.filter(
      (parameter) => parameter.kind === 'context' && parameter.recorded_on === recordedOn,
    ),
  })).filter((group) => group.fields.length > 0);

  const calculated = template.parameters.filter((parameter) => parameter.kind === 'calculated');

  const rule = describeRunRule(template);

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
              <SlidersHorizontalIcon /> Edit fields
            </Button>
          )
        }
      />

      <FormView>
        <FormSection
          title="When is it running?"
          columns={1}
          actions={
            can.update && (
              <Button size="sm" variant="outline" onClick={() => openRule(template.id)}>
                {rule ? 'Change' : 'Set up'}
              </Button>
            )
          }
        >
          {rule ? (
            <div>
              <p className="text-2xl leading-tight font-light tracking-tight text-balance">{rule.running}</p>
              <p className="text-muted-foreground mt-2 text-sm">{rule.off}</p>
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              Set this up to see running time, stops and OEE for these devices.
            </p>
          )}
        </FormSection>
        <FormSection title="Device readings" columns={1}>
          {readings.length === 0 ? (
            <EmptyState
              title="No readings yet"
              description="Add what these devices send automatically."
              action={
                can.update ? (
                  <Button size="sm" onClick={() => openParameters(template.id)}>
                    Add fields
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <FieldTable columns={SENT_COLUMNS} fields={readings} />
          )}
        </FormSection>
        {calculated.length > 0 && (
          <FormSection title="Calculated" columns={1}>
            <FieldTable columns={CALCULATED_COLUMNS} fields={calculated} />
          </FormSection>
        )}
        {details.map(({ title, columns, fields }) => (
          <FormSection key={title} title={title} columns={1}>
            <FieldTable columns={columns} fields={fields} />
          </FormSection>
        ))}
      </FormView>

      <TemplateDevicesSection templateId={template.id} />
    </>
  );
}

function FieldTable({
  columns,
  fields,
}: {
  columns: DataTableColumn<TemplateParameter>[];
  fields: TemplateParameter[];
}) {
  return (
    <div className="overflow-hidden">
      <DataTable columns={columns} rows={fields} getRowId={(field) => field.id} />
    </div>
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

  const canAdd = usePermission(NEW_DEVICE.permission);

  const [adding, setAdding] = useState(false);

  const getSpotPath = useCallback((device: Device) => getPathLabel(device.location_id), [getPathLabel]);

  return (
    <>
      <DeviceListSection
        devices={devices}
        isPending={isPending}
        isError={isError}
        isFetching={isFetching}
        onRetry={() => void refetch()}
        getSubtitle={getSpotPath}
        empty={{
          title: 'No devices use this template',
          description: 'Pick this template when you add a device.',
        }}
        onCreate={canAdd ? () => setAdding(true) : undefined}
      />
      {adding && (
        <DeviceCreateDialog
          open
          templateId={templateId}
          onClose={() => setAdding(false)}
          onCreated={() => undefined}
        />
      )}
    </>
  );
}
