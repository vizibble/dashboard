import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import {
  MAX_SHIFTS,
  shiftHours,
  type OrganisationSettingsFields,
  type Shift,
} from '@vizibble/shared/settings';
import { Controller, useFieldArray, useWatch, type UseFormReturn } from 'react-hook-form';

import {
  coveredHours,
  formatHours,
  nextShift,
  presetAnchor,
  SHIFT_PRESETS,
} from '@/app/pages/settings/shared/lib/shifts';
import { FormSection } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { TimePicker } from '@/app/shared/components/ui/time-picker';
import { cn } from '@/app/shared/utils/cn';

type ProductionDaySectionProps = {
  form: UseFormReturn<OrganisationSettingsFields>;
  disabled: boolean;
};

const DAY_START_CHOICES = ['06:00', '08:00'];

const GRID = 'sm:grid-cols-[minmax(0,1fr)_10rem_10rem_7rem_2rem]';

export function ProductionDaySection({ form, disabled }: ProductionDaySectionProps) {
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = form;

  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: 'shifts',
  });

  const shifts = useWatch({ control, name: 'shifts' });

  const dayStart = useWatch({ control, name: 'day_start' });

  const covered = coveredHours(shifts);

  const applyPreset = (preset: Shift[]) => {
    replace(preset);

    const start = preset[0]?.start;

    if (start && dayStart !== start) {
      setValue('day_start', start, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  return (
    <FormSection title="Working hours" columns={1}>
      <Field className="gap-2">
        <div className="space-y-1">
          <FieldLabel htmlFor="settings-day-start">Production day starts at</FieldLabel>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Controller
            control={control}
            name="day_start"
            render={({ field }) => (
              <TimePicker
                id="settings-day-start"
                className="w-40"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                disabled={disabled}
                invalid={Boolean(errors.day_start)}
                aria-describedby="settings-day-start-help"
              />
            )}
          />

          <div className="flex flex-wrap gap-1" role="group" aria-label="Common start times">
            {DAY_START_CHOICES.map((choice) => (
              <Button
                key={choice}
                type="button"
                size="sm"
                variant={dayStart === choice ? 'secondary' : 'ghost'}
                aria-pressed={dayStart === choice}
                disabled={disabled}
                className="tabular-nums"
                onClick={() =>
                  setValue('day_start', choice, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              >
                {choice}
              </Button>
            ))}
          </div>
        </div>
        {errors.day_start && <FieldError>{errors.day_start.message}</FieldError>}
      </Field>

      <fieldset className="space-y-4" disabled={disabled}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <legend className="text-sm font-medium">Factory shifts</legend>
          </div>

          {fields.length > 0 && (
            <span
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium tabular-nums',
                covered >= 24
                  ? 'bg-muted text-muted-foreground'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
              )}
            >
              {covered >= 24
                ? '24 hours covered'
                : `${formatHours(covered)} covered · ${formatHours(24 - covered)} uncovered`}
            </span>
          )}
        </div>

        {fields.length === 0 ? (
          <div className="bg-muted/20 rounded-xl border border-dashed p-4 sm:p-5">
            <div className="space-y-1">
              <p className="text-sm font-medium">Set up your organisation shifts</p>
            </div>

            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {SHIFT_PRESETS.map((preset) => {
                const preview = preset.build(presetAnchor(dayStart));

                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => applyPreset(preview)}
                    className="bg-background hover:border-primary/50 hover:bg-accent focus-visible:ring-ring rounded-lg border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                  >
                    <span className="block text-sm font-medium">{preset.label}</span>
                    <span className="text-muted-foreground mt-1 block text-xs leading-relaxed">
                      {preset.description}
                    </span>
                    <span className="text-foreground mt-3 block text-xs font-medium tabular-nums">
                      {preview.map((shift) => `${shift.start}–${shift.end}`).join(' · ')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 border-t pt-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="px-0"
                onClick={() => append(nextShift([], dayStart))}
              >
                <PlusIcon aria-hidden="true" />
                Create a shift
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div
              aria-hidden="true"
              className={cn(
                'text-muted-foreground hidden items-center gap-2 px-2 text-xs font-medium sm:grid',
                GRID,
              )}
            >
              <span>Shift name</span>
              <span>Starts at</span>
              <span>Ends at</span>
              <span>Duration</span>
              <span />
            </div>

            <ul className="space-y-2">
              {fields.map((field, index) => {
                const shift = shifts[index];

                const shiftErrors = errors.shifts?.[index];

                const valid = shift !== undefined && shift.start !== shift.end;

                const overnight = valid && shift.end < shift.start;

                return (
                  <li
                    key={field.id}
                    className={cn(
                      'bg-background sm:bg-muted/30 grid grid-cols-2 items-start gap-3 rounded-lg border p-3 sm:items-center sm:gap-2 sm:border-0 sm:p-2',
                      GRID,
                    )}
                  >
                    <div className="col-span-2 space-y-1 sm:col-span-1">
                      <span className="text-muted-foreground text-xs font-medium sm:hidden">Shift name</span>
                      <Input
                        aria-label={`Shift ${index + 1} name`}
                        placeholder="e.g. Morning"
                        disabled={disabled}
                        aria-invalid={Boolean(shiftErrors?.name)}
                        {...register(`shifts.${index}.name`)}
                      />
                      {shiftErrors?.name && <FieldError>{shiftErrors.name.message}</FieldError>}
                    </div>

                    <div className="space-y-1">
                      <span className="text-muted-foreground text-xs font-medium sm:hidden">Starts at</span>
                      <Controller
                        control={control}
                        name={`shifts.${index}.start`}
                        render={({ field }) => (
                          <TimePicker
                            aria-label={`Shift ${index + 1} start`}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            disabled={disabled}
                            invalid={Boolean(shiftErrors?.start)}
                          />
                        )}
                      />
                      {shiftErrors?.start && <FieldError>{shiftErrors.start.message}</FieldError>}
                    </div>

                    <div className="space-y-1">
                      <span className="text-muted-foreground text-xs font-medium sm:hidden">Ends at</span>
                      <Controller
                        control={control}
                        name={`shifts.${index}.end`}
                        render={({ field }) => (
                          <TimePicker
                            aria-label={`Shift ${index + 1} end`}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            disabled={disabled}
                            invalid={Boolean(shiftErrors?.end)}
                          />
                        )}
                      />
                      {shiftErrors?.end && <FieldError>{shiftErrors.end.message}</FieldError>}
                    </div>

                    <div className="text-muted-foreground flex h-9 items-center gap-1 text-xs tabular-nums">
                      <span>{valid ? formatHours(shiftHours(shift)) : '—'}</span>
                      {overnight && <span>· Overnight</span>}
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={disabled}
                      className="text-muted-foreground hover:text-destructive col-span-2 justify-self-end sm:col-span-1 sm:justify-self-center"
                      aria-label={`Remove shift ${shift?.name || index + 1}`}
                      onClick={() => remove(index)}
                    >
                      <TrashIcon aria-hidden="true" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {fields.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-t pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={fields.length >= MAX_SHIFTS}
              onClick={() => append(nextShift(shifts, dayStart))}
            >
              <PlusIcon aria-hidden="true" />
              Add shift
            </Button>

            {fields.length >= MAX_SHIFTS && (
              <span className="text-muted-foreground text-xs">Maximum of {MAX_SHIFTS} shifts reached.</span>
            )}

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-muted-foreground ml-auto"
              disabled={disabled}
              onClick={() => replace([])}
            >
              Clear shifts
            </Button>
          </div>
        )}

        {errors.shifts?.root && <FieldError>{errors.shifts.root.message}</FieldError>}
        {errors.shifts?.message && <FieldError>{errors.shifts.message}</FieldError>}
      </fieldset>
    </FormSection>
  );
}
