import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { WidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import { SOURCE_MODES } from '@/app/pages/dashboards/shared/lib/widget-input';
import type { DashboardDetail } from '@/app/pages/dashboards/shared/types';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { toLocationOptions } from '@/app/pages/locations/shared/lib/location-options';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import { useFetchTemplates } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { isOneOf } from '@/app/shared/utils/is-one-of';

const FILTER_FROM = 10;

type WidgetSourceFieldsProps = Pick<WidgetEditor, 'sourceMode' | 'sources' | 'set' | 'chooseSourceMode'> & {
  dashboard: DashboardDetail;
};

/** Which devices the widget reads: the dashboard's, chosen devices, or one location. */
export function WidgetSourceFields({
  dashboard,
  sourceMode,
  sources,
  set,
  chooseSourceMode,
}: WidgetSourceFieldsProps) {
  const { organisation } = useOrganisationContext();

  const { data: devices = [] } = useFetchDevices(organisation.id);

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const { data: templates = [] } = useFetchTemplates(organisation.id);

  const scopeDevices = useMemo(() => {
    if (dashboard.device_id) {
      return devices.filter((device) => device.id === dashboard.device_id);
    }
    if (dashboard.template_id) {
      return devices.filter((device) => device.template_id === dashboard.template_id);
    }

    return devices;
  }, [dashboard.device_id, dashboard.template_id, devices]);

  const locationOptions = useMemo(
    () => toLocationOptions(locations, new Map(locations.map((location) => [location.id, location]))),
    [locations],
  );

  const dashboardLocation = locations.find((location) => location.id === dashboard.location_id);

  const dashboardLocationLabel = dashboardLocation
    ? getLocationType(dashboardLocation).label.toLowerCase()
    : 'location';

  const [search, setSearch] = useState('');

  const shownDevices = scopeDevices.filter((device) =>
    device.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const toggleDevice = (deviceId: string, checked: boolean) =>
    set(
      'sources',
      checked
        ? [...sources, { device_id: deviceId }]
        : sources.filter((source) => source.device_id !== deviceId),
    );

  return (
    <>
      {dashboard.scope !== 'device' && (
        <Field>
          <FieldLabel htmlFor="widget-source">Machines</FieldLabel>
          <Select
            value={sourceMode}
            onValueChange={(value) => isOneOf(SOURCE_MODES, value) && chooseSourceMode(value)}
          >
            <SelectTrigger id="widget-source" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="dashboard">
                {dashboardDevicesLabel(dashboard.scope, dashboardLocationLabel)}
              </SelectItem>
              <SelectItem value="devices">Specific machines</SelectItem>
              {dashboard.scope !== 'template' && (
                <SelectItem value="location">Machines in a location</SelectItem>
              )}
              {dashboard.scope === 'organisation' && (
                <SelectItem value="template">Machines using a template</SelectItem>
              )}
            </SelectContent>
          </Select>
        </Field>
      )}

      {sourceMode === 'devices' && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Pick machines</legend>
          {scopeDevices.length > FILTER_FROM && (
            <Input
              className="mb-2"
              aria-label="Filter machines"
              placeholder="Filter machines"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          {scopeDevices.length === 0 ? (
            <p className="text-muted-foreground text-sm">No machines yet.</p>
          ) : (
            <div className="grid max-h-40 gap-1 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
              {shownDevices.map((device) => (
                <CheckboxField
                  key={device.id}
                  id={`widget-device-${device.id}`}
                  checked={sources.some((source) => source.device_id === device.id)}
                  onCheckedChange={(checked) => toggleDevice(device.id, checked)}
                >
                  {device.name}
                </CheckboxField>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {sourceMode === 'location' && (
        <Field>
          <FieldLabel htmlFor="widget-location">Location</FieldLabel>
          <Select
            value={sources[0]?.location_id ?? ''}
            onValueChange={(value) => set('sources', [{ location_id: value, include_child_locations: true }])}
          >
            <SelectTrigger id="widget-location" className="w-full">
              <SelectValue placeholder="Select a location" />
            </SelectTrigger>
            <SelectContent>
              {locationOptions.map((location) => (
                <SelectItem key={location.id} value={location.id}>
                  {location.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      {sourceMode === 'template' && (
        <Field>
          <FieldLabel htmlFor="widget-template">Template</FieldLabel>
          <Select
            value={sources[0]?.template_id ?? ''}
            onValueChange={(value) => set('sources', [{ template_id: value }])}
          >
            <SelectTrigger id="widget-template" className="w-full">
              <SelectValue placeholder="Select a template" />
            </SelectTrigger>
            <SelectContent>
              {templates.map((template) => (
                <SelectItem key={template.id} value={template.id}>
                  {template.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
    </>
  );
}

function dashboardDevicesLabel(scope: DashboardDetail['scope'], locationLabel: string) {
  if (scope === 'location') {
    return `All machines in this ${locationLabel}`;
  }
  if (scope === 'template') {
    return 'All machines using this template';
  }

  return 'All machines';
}
