import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { CreateHere, LinkField } from '@/app/pages/(organisation)/shared/components/create-here';
import { NEW_DEVICE } from '@/app/pages/devices/shared/components/new-device';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { NEW_LOCATION } from '@/app/pages/locations/shared/components/new-location';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { toLocationOptions } from '@/app/pages/locations/shared/lib/location-options';
import { NEW_TEMPLATE } from '@/app/pages/templates/shared/components/new-template';
import { useFetchTemplates } from '@/app/pages/templates/shared/hooks/use-template-queries';
import { CheckboxField } from '@/app/shared/components/builder/checkbox-field';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { isOneOf } from '@/app/shared/utils/is-one-of';
import { namedOptions } from '@/app/shared/utils/named-options';

type Source = {
  device_id?: string | null;
  location_id?: string | null;
  template_id?: string | null;
};

const MODES = ['all', 'devices', 'location', 'template'] as const;

type Mode = (typeof MODES)[number];

const MODE_LABELS: Record<Mode, string> = {
  all: 'All devices',
  devices: 'Chosen devices',
  location: 'Everything in a location',
  template: 'Every device on a template',
};

function modeOf(sources: Source[]): Mode {
  const [first] = sources;

  if (!first) {
    return 'all';
  }
  if (first.location_id) {
    return 'location';
  }
  if (first.template_id) {
    return 'template';
  }

  return 'devices';
}

type SourcesFieldProps = {
  id: string;
  sources: Source[];
  onChange: (sources: Source[]) => void;
};

/** Which devices an alert watches. Nothing chosen means the whole organisation. */
export function SourcesField({ id, sources, onChange }: SourcesFieldProps) {
  const { organisation } = useOrganisationContext();

  const { data: devices = [], isSuccess: devicesLoaded } = useFetchDevices(organisation.id);

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const { data: templates = [] } = useFetchTemplates(organisation.id);

  const locationOptions = useMemo(
    () => toLocationOptions(locations, new Map(locations.map((location) => [location.id, location]))),
    [locations],
  );

  // The mode is its own choice: "Chosen devices" with nothing ticked yet must stay open.
  const [mode, setMode] = useState<Mode>(() => modeOf(sources));

  const chosenDevices = new Set(sources.map((source) => source.device_id).filter(Boolean));

  const changeMode = (next: Mode) => {
    setMode(next);
    if (next === 'location' && locationOptions[0]) {
      onChange([{ location_id: locationOptions[0].id }]);

      return;
    }
    if (next === 'template' && templates[0]) {
      onChange([{ template_id: templates[0].id }]);

      return;
    }
    onChange([]);
  };

  const toggleDevice = (deviceId: string, checked: boolean) => {
    const others = sources.filter((source) => source.device_id && source.device_id !== deviceId);

    onChange(checked ? [...others, { device_id: deviceId }] : others);
  };

  return (
    <div className="flex flex-col gap-4">
      <Field>
        <FieldLabel htmlFor={`${id}-mode`}>Devices</FieldLabel>
        <Select value={mode} onValueChange={(value) => isOneOf(MODES, value) && changeMode(value)}>
          <SelectTrigger id={`${id}-mode`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MODES.map((value) => (
              <SelectItem key={value} value={value}>
                {MODE_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {mode === 'devices' && devices.length > 0 && (
        <fieldset className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-md border p-3">
          <legend className="sr-only">Devices to include</legend>
          {devices.map((device) => (
            <CheckboxField
              key={device.id}
              id={`${id}-device-${device.id}`}
              checked={chosenDevices.has(device.id)}
              onCheckedChange={(checked) => toggleDevice(device.id, checked)}
            >
              {device.name}
            </CheckboxField>
          ))}
        </fieldset>
      )}

      {mode === 'devices' && devicesLoaded && (
        <CreateHere
          kind={NEW_DEVICE}
          isEmpty={devices.length === 0}
          onCreated={(deviceId) => toggleDevice(deviceId, true)}
        />
      )}

      {mode === 'location' && (
        <Field>
          <FieldLabel htmlFor={`${id}-location`}>Location</FieldLabel>
          <LinkField
            id={`${id}-location`}
            kind={NEW_LOCATION}
            options={locationOptions}
            value={sources[0]?.location_id ?? ''}
            onChange={(location_id) => onChange([{ location_id }])}
          />
        </Field>
      )}

      {mode === 'template' && (
        <Field>
          <FieldLabel htmlFor={`${id}-template`}>Template</FieldLabel>
          <LinkField
            id={`${id}-template`}
            kind={NEW_TEMPLATE}
            options={namedOptions(templates)}
            value={sources[0]?.template_id ?? ''}
            onChange={(template_id) => onChange([{ template_id }])}
          />
        </Field>
      )}
    </div>
  );
}
