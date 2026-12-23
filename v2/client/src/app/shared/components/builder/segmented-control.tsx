import { cn } from '@/app/shared/utils/cn';

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

type SegmentedControlProps<T extends string> = {
  /** Names the group for assistive tech; also links the visible label. */
  labelledBy: string;
  value: T;
  options: readonly T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
};

/** A few exclusive choices shown side by side as a radio group of buttons. */
export function SegmentedControl<T extends string>({
  labelledBy,
  value,
  options,
  labels,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className="bg-muted flex flex-wrap gap-1 rounded-lg p-1"
    >
      {options.map((option) => {
        const checked = option === value;

        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onChange(option)}
            onKeyDown={(event) => {
              const step = STEPS[event.key] ?? 0;

              if (step === 0) {
                return;
              }
              event.preventDefault();
              const next = options[(options.indexOf(value) + step + options.length) % options.length];

              if (next) {
                onChange(next);
                const group = event.currentTarget.parentElement;

                requestAnimationFrame(() =>
                  group?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(),
                );
              }
            }}
            className={cn(
              'focus-visible:ring-ring min-h-11 flex-1 rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
              checked
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {labels[option]}
          </button>
        );
      })}
    </div>
  );
}
