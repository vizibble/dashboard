import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

import type { DeviceStatus } from '@vizibble/shared/analytics';

import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { connectivity } from '@/app/pages/devices/shared/lib/connectivity';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { RowActions } from '@/app/shared/components/table/row-actions';
import { formatRelative } from '@/app/shared/utils/time/format-date';

type DevicesTableProps = {
  devices: Device[];
  statusById: ReadonlyMap<string, DeviceStatus>;
};

export function DevicesTable({ devices, statusById }: DevicesTableProps) {
  const { locationsById } = useLocationLookup();

  const { openEdit, openDelete, can } = useDeviceActions();

  const columns: DataTableColumn<Device>[] = [
    {
      id: 'name',
      header: 'Name',
      cell: (device) => (
        <Link
          to={`/devices/${device.id}`}
          className="text-foreground group-hover:text-primary group-focus-within:text-primary font-medium transition-colors"
        >
          {device.name}
        </Link>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      cell: (device) => {
        const { tone, label } = connectivity(statusById.get(device.id)?.status);

        return <Indicator tone={tone}>{label}</Indicator>;
      },
    },
    {
      id: 'seen',
      header: 'Last reading',
      className: 'text-muted-foreground max-md:hidden',
      cell: (device) => {
        const seenAt = statusById.get(device.id)?.last_seen_at;

        return seenAt ? formatRelative(seenAt) : '—';
      },
    },
    {
      id: 'template',
      header: 'Template',
      className: 'max-sm:hidden',
      cell: (device) => (
        <Link to={`/templates/${device.template_id}`} className="hover:text-primary">
          {device.template_name}
        </Link>
      ),
    },
    {
      id: 'location',
      header: 'Location',
      className: 'text-muted-foreground max-sm:hidden',
      cell: (device) => {
        const location = locationsById.get(device.location_id);

        return location ? (
          <Link to={`/locations/${location.id}`} className="hover:text-foreground">
            {location.name}
          </Link>
        ) : (
          '—'
        );
      },
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-14 text-right',
      cell: (device) => (
        <RowActions
          label={device.name}
          actions={[
            can.update && {
              key: 'edit',
              label: 'Edit',
              icon: <PencilSimpleIcon size={14} />,
              onClick: () => openEdit(device.id),
            },
            can.delete && 'separator',
            can.delete && {
              key: 'delete',
              label: 'Delete',
              icon: <TrashIcon size={14} />,
              destructive: true,
              onClick: () => openDelete(device.id),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={devices}
      getRowId={(device) => device.id}
      getRowHref={(device) => `/devices/${device.id}`}
    />
  );
}
