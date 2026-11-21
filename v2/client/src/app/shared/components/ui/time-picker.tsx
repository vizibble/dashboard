import { ClockIcon } from '@phosphor-icons/react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { TimepickerUI } from 'timepicker-ui';

import { Input } from '@/app/shared/components/ui/input';
import { cn } from '@/app/shared/utils/cn';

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

/** Field that opens a clock-face picker (timepicker-ui). Stores a 24-hour "HH:mm" string. */
export function TimePicker({
  id,
  value,
  onChange,
  onBlur,
  disabled,
  invalid,
  'aria-label': ariaLabel = 'Time',
  'aria-describedby': describedBy,
  className,
}: TimePickerProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  const pickerRef = useRef<TimepickerUI | null>(null);

  // The picker is created once; this always calls the latest onChange without rebuilding it.
  const handleConfirm = useEffectEvent(onChange);

  useEffect(() => {
    if (!wrapperRef.current) {
      return;
    }
    const picker = new TimepickerUI(wrapperRef.current, {
      clock: { type: '24h' },
      ui: { animation: true, backdrop: true },
      callbacks: {
        onConfirm: ({ hour, minutes }) => {
          if (hour !== undefined && minutes !== undefined) {
            handleConfirm(`${hour.padStart(2, '0')}:${minutes.padStart(2, '0')}`);
          }
        },
      },
    });

    picker.create();
    pickerRef.current = picker;

    return () => {
      picker.destroy();
      pickerRef.current = null;
    };
  }, []);

  // Keep the picker in step when the form changes the value (reset, presets).
  useEffect(() => {
    if (value && pickerRef.current) {
      pickerRef.current.setValue(value, false);
    }
  }, [value]);

  return (
    <div ref={wrapperRef} className={cn('relative', className)}>
      <Input
        id={id}
        value={value}
        placeholder="--:--"
        readOnly
        disabled={disabled}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        onBlur={onBlur}
        className="[&[readonly]]:hover:border-foreground/20 cursor-pointer bg-transparent pr-9 tabular-nums [&[readonly]]:bg-transparent"
      />
      <ClockIcon
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
      />
    </div>
  );
}
