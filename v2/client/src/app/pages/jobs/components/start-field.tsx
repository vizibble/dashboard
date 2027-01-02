import { useState } from 'react';

import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { Button } from '@/app/shared/components/ui/button';
import { formatWhen } from '@/app/shared/utils/time/format-date';

export type Moment = { label: string; at: Date };

/** When a job starts or a change counts from: now, a moment that is likely, or any other time. */
export function StartField({
  label,
  moments,
  value,
  onChange,
  timezone,
  now,
}: {
  label: string;
  moments: Moment[];
  /** Null is now, whenever it is saved. */
  value: Date | null;
  onChange: (value: Date | null) => void;
  timezone: string | undefined;
  now: Date;
}) {
  const isMoment = value === null || moments.some(({ at }) => at.getTime() === value.getTime());

  const [other, setOther] = useState(false);

  const showOther = other || !isMoment;

  const choose = (next: Date | null) => {
    setOther(false);
    onChange(next);
  };

  const choice = (name: string, pressed: boolean, onClick: () => void) => (
    <Button
      key={name}
      variant="outline"
      aria-pressed={pressed}
      className="border-border aria-pressed:border-primary aria-pressed:bg-tint-cyan aria-pressed:text-tint-cyan-foreground h-auto min-h-10 px-4 py-2 whitespace-normal pointer-coarse:min-h-11"
      onClick={onClick}
    >
      {name}
    </Button>
  );

  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex flex-wrap gap-2">
        {choice('Now', !showOther && value === null, () => choose(null))}
        {moments.map((moment) =>
          choice(
            `${moment.label}, ${formatWhen(moment.at, timezone, now)}`,
            !showOther && value?.getTime() === moment.at.getTime(),
            () => choose(moment.at),
          ),
        )}
        {choice('Other time', showOther, () => {
          setOther(true);
          onChange(value ?? now);
        })}
      </div>
      {showOther && (
        <DateTimeField
          id="job-start"
          label="Time"
          value={(value ?? now).toISOString()}
          onChange={(next) => (next ? onChange(new Date(next)) : choose(null))}
        />
      )}
    </div>
  );
}
