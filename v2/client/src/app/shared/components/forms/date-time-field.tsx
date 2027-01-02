import { CalendarBlankIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';

import { Button } from '@/app/shared/components/ui/button';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { PICKER_TRIGGER, TimeWheels } from '@/app/shared/components/ui/time-picker';
import { to12Hour } from '@/app/shared/utils/time/clock';

type DateTimeFieldProps = {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
  required?: boolean;
  /** What is wrong with this time and how to fix it. */
  error?: string | null;
};

const clockOf = (date: Date) => date.toTimeString().slice(0, 5);

const shown = (date: Date) =>
  `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${to12Hour(clockOf(date))}`;

/**
 * One field for a local date and time, stored as an ISO instant: pick the day, then the time, then Set.
 */
export function DateTimeField({ id, label, value, onChange, required, error }: DateTimeFieldProps) {
  const [open, setOpen] = useState(false);

  const [step, setStep] = useState<'date' | 'time'>('date');

  // What the panel shows until Set. An empty field starts at now.
  const [draft, setDraft] = useState(() => new Date());

  const onOpenChange = (next: boolean) => {
    if (next) {
      setDraft(value ? new Date(value) : new Date());
      setStep('date');
    }
    setOpen(next);
  };

  const pickDay = (day: Date) => {
    setDraft(new Date(new Date(day).setHours(draft.getHours(), draft.getMinutes(), 0, 0)));
    setStep('time');
  };

  const pickTime = (time: string) => {
    const [hours = 0, minutes = 0] = time.split(':').map(Number);

    setDraft(new Date(new Date(draft).setHours(hours, minutes, 0, 0)));
  };

  const save = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Field>
      <FieldLabel htmlFor={id} required={required}>
        {label}
      </FieldLabel>
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <button
            type="button"
            id={id}
            aria-label={`${label}: ${value ? shown(new Date(value)) : 'not set'}`}
            data-invalid={Boolean(error) || undefined}
            className={PICKER_TRIGGER}
          >
            {value ? shown(new Date(value)) : 'Pick date and time'}
            <CalendarBlankIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-78 p-3">
          <div
            role="group"
            aria-label="Date or time"
            className="bg-muted mb-2 grid grid-cols-2 rounded-full p-1"
          >
            {(['date', 'time'] as const).map((name) => (
              <Button
                key={name}
                size="sm"
                variant={step === name ? 'secondary' : 'ghost'}
                aria-pressed={step === name}
                onClick={() => setStep(name)}
              >
                {name === 'date'
                  ? draft.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
                  : to12Hour(clockOf(draft))}
              </Button>
            ))}
          </div>
          {step === 'date' ? (
            <DayPicker
              mode="single"
              required
              showOutsideDays
              weekStartsOn={1}
              selected={draft}
              defaultMonth={draft}
              onSelect={pickDay}
              className="[--rdp-accent-color:var(--primary)]! [--rdp-day-height:2.25rem]! [--rdp-day-width:2.25rem]! [--rdp-day_button-height:2.25rem]! [--rdp-day_button-width:2.25rem]! [--rdp-today-color:var(--accent-foreground)]!"
            />
          ) : (
            <TimeWheels value={clockOf(draft)} onChange={pickTime} />
          )}
          <div className="bg-popover sticky -bottom-3 -mb-3 flex gap-2 py-3">
            {value && (
              <Button variant="ghost" onClick={() => save(null)}>
                Clear
              </Button>
            )}
            <Button className="flex-1" onClick={() => save(draft.toISOString())}>
              Set
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
