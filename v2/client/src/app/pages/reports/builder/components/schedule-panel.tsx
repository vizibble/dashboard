import { useReportTimezone } from '@/app/pages/reports/shared/hooks/use-report-timezone';
import { MAX_DAY_OF_MONTH, reportFrequencies, reportPeriods } from '@vizibble/shared/reports';

import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import {
  formatInTimezone,
  FREQUENCY_LABELS,
  PERIOD_LABELS,
  WEEKDAY_PICKER_ORDER,
  WEEKDAYS,
} from '@/app/pages/reports/shared/lib/labels';
import { ActiveSwitch } from '@/app/shared/components/builder/active-switch';
import { SegmentedControl } from '@/app/shared/components/builder/segmented-control';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { TimePicker } from '@/app/shared/components/ui/time-picker';
import { cn } from '@/app/shared/utils/cn';
import { isOneOf } from '@/app/shared/utils/is-one-of';

const DAYS = Array.from({ length: MAX_DAY_OF_MONTH }, (_, index) => index + 1);

type SchedulePanelProps = Pick<ReportBuilder, 'draft' | 'dispatch' | 'errorOf'> & {
  nextRunAt: Date | null | undefined;
};

function WeekdayPicker({
  value,
  onChange,
  error,
}: {
  value: number[];
  onChange: (weekdays: number[]) => void;
  error: string | undefined;
}) {
  return (
    <fieldset id="report-weekdays" tabIndex={-1}>
      <legend className="mb-2 text-sm font-medium">
        On these days
        <span className="text-destructive ml-1" aria-hidden="true">
          *
        </span>
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {WEEKDAY_PICKER_ORDER.map((day) => {
          const checked = value.includes(day);

          return (
            <button
              key={day}
              type="button"
              role="checkbox"
              aria-checked={checked}
              aria-label={WEEKDAYS[day].long}
              onClick={() => onChange(checked ? value.filter((current) => current !== day) : [...value, day])}
              className={cn(
                'focus-visible:ring-ring h-11 min-w-11 rounded-md border px-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                checked
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-background text-muted-foreground hover:text-foreground',
              )}
            >
              {WEEKDAYS[day].short}
            </button>
          );
        })}
      </div>
      <FieldError className="mt-2">{error}</FieldError>
    </fieldset>
  );
}

/** How often the report goes out, when, in which timezone, and which data it covers. */
export function SchedulePanel({ draft, dispatch, nextRunAt, errorOf }: SchedulePanelProps) {
  const timezone = useReportTimezone();

  const patch = (values: Partial<typeof draft>) => dispatch({ type: 'patch', patch: values });

  return (
    <div className="flex flex-col gap-4">
      <ActiveSwitch
        enabled={draft.enabled}
        onChange={(enabled) => patch({ enabled })}
        activeText="Sends automatically on this schedule."
        pausedText="Nothing is sent automatically. You can still send it manually or send a test."
      />

      <p aria-live="polite" className="text-muted-foreground px-1 text-sm">
        Next delivery:{' '}
        <span className="text-foreground font-medium">
          {draft.enabled && nextRunAt ? formatInTimezone(nextRunAt, timezone) : 'None while paused'}
        </span>
      </p>

      <Field>
        <FieldLabel id="report-frequency-label" required>
          How often
        </FieldLabel>
        <SegmentedControl
          labelledBy="report-frequency-label"
          value={draft.frequency}
          options={reportFrequencies}
          labels={FREQUENCY_LABELS}
          onChange={(frequency) => dispatch({ type: 'set-frequency', frequency })}
        />
      </Field>

      {draft.frequency === 'weekly' && (
        <WeekdayPicker
          value={draft.weekdays}
          onChange={(weekdays) => patch({ weekdays })}
          error={errorOf('weekdays')}
        />
      )}

      {draft.frequency === 'monthly' && (
        <Field>
          <FieldLabel htmlFor="report-day" required>
            Day of the month
          </FieldLabel>
          <Select
            value={String(draft.day_of_month ?? 1)}
            onValueChange={(value) => patch({ day_of_month: Number(value) })}
          >
            <SelectTrigger id="report-day" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DAYS.map((day) => (
                <SelectItem key={day} value={String(day)}>
                  {day}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}

      <Field>
        <FieldLabel htmlFor="report-time" required>
          Send at
        </FieldLabel>
        <TimePicker
          id="report-time"
          aria-label="Send at"
          value={draft.send_time}
          onChange={(send_time) => patch({ send_time })}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="report-period" required>
          Report covers
        </FieldLabel>
        <Select
          value={draft.period}
          onValueChange={(value) => isOneOf(reportPeriods, value) && patch({ period: value })}
        >
          <SelectTrigger id="report-period" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {reportPeriods.map((period) => (
              <SelectItem key={period} value={period}>
                {PERIOD_LABELS[period]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </div>
  );
}
