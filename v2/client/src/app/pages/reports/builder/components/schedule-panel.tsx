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
import { Field, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { cn } from '@/app/shared/utils/cn';
import { isOneOf } from '@/app/shared/utils/is-one-of';

const DAYS = Array.from({ length: MAX_DAY_OF_MONTH }, (_, index) => index + 1);

type SchedulePanelProps = Pick<ReportBuilder, 'draft' | 'dispatch'> & {
  nextRunAt: Date | null | undefined;
};

/** On/off for the schedule, saying in words what each state means. */
function ScheduleSwitch({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <div className="flex flex-col gap-0.5">
        <span id="schedule-switch-label" className="text-sm font-medium">
          {enabled ? 'Active' : 'Paused'}
        </span>
        <span id="schedule-switch-help" className="text-muted-foreground text-sm">
          {enabled
            ? 'Sends automatically on this schedule.'
            : 'Nothing is sent automatically. You can still send it manually or send a test.'}
        </span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-labelledby="schedule-switch-label"
        onClick={() => onChange(!enabled)}
        className={cn(
          'focus-visible:ring-ring relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:ring-2 focus-visible:outline-none',
          enabled ? 'bg-primary' : 'bg-muted-foreground/30',
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'bg-background size-5 rounded-full shadow-sm transition-transform',
            enabled ? 'translate-x-5' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (weekdays: number[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">On these days</legend>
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
                'focus-visible:ring-ring h-9 min-w-11 rounded-md border px-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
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
      {value.length === 0 && <p className="text-destructive mt-2 text-xs">Choose at least one day.</p>}
    </fieldset>
  );
}

/** How often the report goes out, when, in which timezone, and which data it covers. */
export function SchedulePanel({ draft, dispatch, nextRunAt }: SchedulePanelProps) {
  const timezone = useReportTimezone();

  const patch = (values: Partial<typeof draft>) => dispatch({ type: 'patch', patch: values });

  return (
    <div className="flex flex-col gap-4">
      <ScheduleSwitch enabled={draft.enabled} onChange={(enabled) => patch({ enabled })} />

      <p aria-live="polite" className="text-muted-foreground px-1 text-sm">
        Next delivery:{' '}
        <span className="text-foreground font-medium">
          {draft.enabled && nextRunAt ? formatInTimezone(nextRunAt, timezone) : 'None while paused'}
        </span>
      </p>

      <Field>
        <FieldLabel htmlFor="report-frequency">Frequency</FieldLabel>
        <Select
          value={draft.frequency}
          onValueChange={(value) =>
            isOneOf(reportFrequencies, value) && dispatch({ type: 'set-frequency', frequency: value })
          }
        >
          <SelectTrigger id="report-frequency" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {reportFrequencies.map((frequency) => (
              <SelectItem key={frequency} value={frequency}>
                {FREQUENCY_LABELS[frequency]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>

      {draft.frequency === 'weekly' && (
        <WeekdayPicker value={draft.weekdays} onChange={(weekdays) => patch({ weekdays })} />
      )}

      {draft.frequency === 'monthly' && (
        <Field>
          <FieldLabel htmlFor="report-day">Day of the month</FieldLabel>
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
        <FieldLabel htmlFor="report-time">Send at</FieldLabel>
        <Input
          id="report-time"
          type="time"
          step={300}
          required
          className="w-full"
          value={draft.send_time}
          onChange={(event) => event.target.value && patch({ send_time: event.target.value })}
        />
      </Field>

      <Field>
        <FieldLabel htmlFor="report-period">Report covers</FieldLabel>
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
