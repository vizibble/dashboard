import type { OrganisationSettingsFields } from '@vizibble/shared/organisation';
import { useMemo } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';

import { TimezonePicker } from '@/app/shared/components/forms/timezone-picker';
import { Button } from '@/app/shared/components/ui/button';
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { browserTimezone, findTimezone, timezoneOptions } from '@/app/shared/utils/time/timezones';

type TimezoneFieldProps = {
  control: Control<OrganisationSettingsFields>;
  disabled: boolean;
};

export function TimezoneField({ control, disabled }: TimezoneFieldProps) {
  const options = useMemo(() => timezoneOptions(), []);

  const value = useWatch({ control, name: 'timezone' });

  const selected = findTimezone(options, value);

  const deviceName = browserTimezone();

  const device = deviceName ? findTimezone(options, deviceName) : undefined;

  const showSuggestion = device && !disabled && device.value !== selected?.value;

  return (
    <Field className="gap-2">
      <FieldLabel htmlFor="settings-timezone">Time zone</FieldLabel>

      <Controller
        name="timezone"
        control={control}
        render={({ field }) => (
          <TimezonePicker
            id="settings-timezone"
            value={field.value}
            onChange={field.onChange}
            disabled={disabled}
          />
        )}
      />

      {showSuggestion && (
        <Controller
          name="timezone"
          control={control}
          render={({ field }) => (
            <div className="bg-muted/30 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2.5">
              <p className="text-muted-foreground text-xs">
                Your device uses <span className="text-foreground font-medium">{device.name}</span>.
              </p>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                onClick={() => field.onChange(device.value)}
              >
                Use device time zone
              </Button>
            </div>
          )}
        />
      )}
    </Field>
  );
}
