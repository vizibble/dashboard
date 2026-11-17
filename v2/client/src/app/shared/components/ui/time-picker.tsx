import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { cn } from '@/app/shared/utils/cn';

const HOURS = Array.from({ length: 24 }, (_, hour) => pad(hour));

const MINUTE_STEP = 5;

const MINUTES = Array.from({ length: 60 / MINUTE_STEP }, (_, index) => pad(index * MINUTE_STEP));

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function splitTime(value: string): { hour: string; minute: string } {
  const match = /^(\d{2}):(\d{2})$/.exec(value);

  return { hour: match?.[1] ?? '', minute: match?.[2] ?? '' };
}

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

/** Hour and minute selects. Stores a 24-hour "HH:mm" string. */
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
  const { hour, minute } = splitTime(value);

  // A saved time may not sit on the step (e.g. 06:07); keep it selectable.
  const minutes = minute && !MINUTES.includes(minute) ? [...MINUTES, minute].sort() : MINUTES;

  return (
    <div role="group" aria-label={ariaLabel} className={cn('flex items-center gap-1.5', className)}>
      <Select
        value={hour}
        onValueChange={(next) => onChange(`${next}:${minute || '00'}`)}
        disabled={disabled}
      >
        <SelectTrigger
          id={id}
          aria-label={`${ariaLabel} hour`}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onBlur={onBlur}
          className="flex-1 tabular-nums"
        >
          <SelectValue placeholder="HH" />
        </SelectTrigger>
        <SelectContent>
          {HOURS.map((option) => (
            <SelectItem key={option} value={option} className="tabular-nums">
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span aria-hidden="true" className="text-muted-foreground">
        :
      </span>

      <Select
        value={minute}
        onValueChange={(next) => onChange(`${hour || '00'}:${next}`)}
        disabled={disabled}
      >
        <SelectTrigger
          aria-label={`${ariaLabel} minute`}
          aria-invalid={invalid}
          onBlur={onBlur}
          className="flex-1 tabular-nums"
        >
          <SelectValue placeholder="MM" />
        </SelectTrigger>
        <SelectContent>
          {minutes.map((option) => (
            <SelectItem key={option} value={option} className="tabular-nums">
              {option}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
