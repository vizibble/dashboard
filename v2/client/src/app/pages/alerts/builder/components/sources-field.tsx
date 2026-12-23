import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { toLocationOptions } from '@/app/pages/locations/shared/lib/location-options';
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

type Source = {
  device_id?: string | null;
  location_id?: string | null;
  template_id?: string | null;
  include_child_locations?: boolean;
};

const MODES = ['all', 'devices', 'location', 'template'] as const;

type Mode = (typeof MODES)[number];

const MODE_LABELS: Record<Mode, string> = {
  all: 'All machines',
  devices: 'Chosen machines',
  location: 'Everything in a location',
  template: 'Every machine on a template',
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

  const { data: devices = [] } = useFetchDevices(organisation.id);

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
      onChange([{ location_id: locationOptions[0].id, include_child_locations: true }]);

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
        <FieldLabel htmlFor={`${id}-mode`}>Machines</FieldLabel>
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

      {mode === 'devices' && (
        <fieldset className="flex max-h-48 flex-col gap-2 overflow-y-auto rounded-md border p-3">
          <legend className="sr-only">Machines to include</legend>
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

      {mode === 'location' && (
        <Field>
          <FieldLabel htmlFor={`${id}-location`}>Location</FieldLabel>
          <Select
            value={sources[0]?.location_id ?? ''}
            onValueChange={(value) => onChange([{ location_id: value, include_child_locations: true }])}
          >
            <SelectTrigger id={`${id}-location`} className="w-full">
              <SelectValue placeholder="Choose a location" />
            </SelectTrigger>
            <SelectContent>
              {locationOptions.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      {mode === 'template' && (
        <Field>
          <FieldLabel htmlFor={`${id}-template`}>Template</FieldLabel>
          <Select
            value={sources[0]?.template_id ?? ''}
            onValueChange={(value) => onChange([{ template_id: value }])}
          >
            <SelectTrigger id={`${id}-template`} className="w-full">
              <SelectValue placeholder="Choose a template" />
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
    </div>
  );
}
