import { WheelPicker, WheelPickerWrapper, type WheelPickerOption } from '@ncdai/react-wheel-picker';
import '@ncdai/react-wheel-picker/style.css';
import { ClockIcon } from '@phosphor-icons/react';
import { useState } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { cn } from '@/app/shared/utils/cn';
import { to12Hour } from '@/app/shared/utils/time/clock';

type TimePickerProps = {
  id?: string;
  /** 24-hour "HH:mm", or an empty string when no time is chosen. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  'aria-label'?: string;
  'aria-describedby'?: string;
  className?: string;
};

const two = (number: number) => String(number).padStart(2, '0');

const numbers = (count: number, from: number): WheelPickerOption<number>[] =>
  Array.from({ length: count }, (_, index) => ({ value: index + from, label: two(index + from) }));

const HOURS = numbers(12, 1);

const MINUTES = numbers(60, 0);

const HALVES: WheelPickerOption[] = [
  { value: 'AM', label: 'AM' },
  { value: 'PM', label: 'PM' },
];

const WHEEL = {
  optionItemHeight: 44,
  visibleCount: 16,
  classNames: {
    optionItem: 'text-muted-foreground text-lg tabular-nums',
    highlightWrapper: 'bg-accent text-accent-foreground',
    highlightItem: 'text-xl font-semibold tabular-nums',
  },
};

/** Scroll wheels for hour, minute and AM/PM, over a 24-hour "HH:mm". */
export function TimeWheels({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [hours = 9, minutes = 0] = value.split(':').map(Number);

  const hour = hours % 12 || 12;

  const half = hours < 12 ? 'AM' : 'PM';

  const pick = (nextHour: number, nextMinutes: number, nextHalf: string) =>
    onChange(`${two((nextHour % 12) + (nextHalf === 'PM' ? 12 : 0))}:${two(nextMinutes)}`);

  return (
    <WheelPickerWrapper className="w-full touch-none">
      <WheelPicker
        {...WHEEL}
        infinite
        options={HOURS}
        value={hour}
        onValueChange={(next) => pick(next, minutes, half)}
      />
      <WheelPicker
        {...WHEEL}
        infinite
        options={MINUTES}
        value={minutes}
        onValueChange={(next) => pick(hour, next, half)}
      />
      <WheelPicker
        {...WHEEL}
        options={HALVES}
        value={half}
        onValueChange={(next) => pick(hour, minutes, next)}
      />
    </WheelPickerWrapper>
  );
}

/** What a picker field looks like when closed. */
export const PICKER_TRIGGER =
  'border-input bg-card/70 hover:border-foreground/20 focus-visible:border-ring focus-visible:ring-ring/50 data-invalid:border-destructive transition-interactive flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 text-base tabular-nums shadow-xs outline-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 md:text-sm pointer-coarse:h-11';

/** The app's one way to pick a time: scroll wheels for hour, minute and AM/PM. Stores 24-hour "HH:mm". */
export function TimePicker({
  id,
  value,
  onChange,
  onBlur,
  disabled,
  invalid,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  className,
}: TimePickerProps) {
  const [open, setOpen] = useState(false);

  // What the wheels show until Done. A field with no time yet starts at 9:00 AM.
  const [draft, setDraft] = useState('09:00');

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setDraft(value || '09:00');
        } else {
          onBlur?.();
        }
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          disabled={disabled}
          aria-label={ariaLabel && `${ariaLabel}: ${value ? to12Hour(value) : 'not set'}`}
          aria-describedby={describedBy}
          data-invalid={invalid || undefined}
          className={cn(PICKER_TRIGGER, className)}
        >
          {value ? to12Hour(value) : '--:--'}
          <ClockIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3">
        <TimeWheels value={draft} onChange={setDraft} />
        <Button
          className="mt-3 w-full"
          onClick={() => {
            onChange(draft);
            onBlur?.();
            setOpen(false);
          }}
        >
          Set {to12Hour(draft)}
        </Button>
      </PopoverContent>
    </Popover>
  );
}
