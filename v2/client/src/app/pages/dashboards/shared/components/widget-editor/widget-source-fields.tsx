import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { CreateHere, LinkField } from '@/app/pages/(organisation)/shared/components/create-here';
import type { WidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import { SOURCE_MODES } from '@/app/pages/dashboards/shared/lib/widget-input';
import type { DashboardDetail } from '@/app/pages/dashboards/shared/types';
import { NEW_DEVICE } from '@/app/pages/devices/shared/components/new-device';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { NEW_LOCATION } from '@/app/pages/locations/shared/components/new-location';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { toLocationOptions } from '@/app/pages/locations/shared/lib/location-options';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import { NEW_TEMPLATE } from '@/app/pages/templates/shared/components/new-template';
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
import { namedOptions } from '@/app/shared/utils/named-options';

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
          <FieldLabel htmlFor="widget-source">Devices</FieldLabel>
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
              <SelectItem value="devices">Specific devices</SelectItem>
              {dashboard.scope !== 'template' && (
                <SelectItem value="location">Devices in a location</SelectItem>
              )}
              {dashboard.scope === 'organisation' && (
                <SelectItem value="template">Devices using a template</SelectItem>
              )}
            </SelectContent>
          </Select>
        </Field>
      )}

      {sourceMode === 'devices' && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Pick devices</legend>
          {scopeDevices.length > FILTER_FROM && (
            <Input
              className="mb-2"
              aria-label="Filter devices"
              placeholder="Filter devices"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          )}
          {scopeDevices.length > 0 && (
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
          <CreateHere
            kind={NEW_DEVICE}
            isEmpty={scopeDevices.length === 0}
            // On a template's or location's dashboard, the new device may not belong.
            onCreated={(deviceId) => dashboard.scope === 'organisation' && toggleDevice(deviceId, true)}
          />
        </fieldset>
      )}

      {sourceMode === 'location' && (
        <Field>
          <FieldLabel htmlFor="widget-location">Location</FieldLabel>
          <LinkField
            id="widget-location"
            kind={NEW_LOCATION}
            options={locationOptions}
            value={sources[0]?.location_id ?? ''}
            onChange={(location_id) => set('sources', [{ location_id }])}
          />
        </Field>
      )}
      {sourceMode === 'template' && (
        <Field>
          <FieldLabel htmlFor="widget-template">Template</FieldLabel>
          <LinkField
            id="widget-template"
            kind={NEW_TEMPLATE}
            options={namedOptions(templates)}
            value={sources[0]?.template_id ?? ''}
            onChange={(template_id) => set('sources', [{ template_id }])}
          />
        </Field>
      )}
    </>
  );
}

function dashboardDevicesLabel(scope: DashboardDetail['scope'], locationLabel: string) {
  if (scope === 'location') {
    return `All devices in this ${locationLabel}`;
  }
  if (scope === 'template') {
    return 'All devices using this template';
  }

  return 'All devices';
}
