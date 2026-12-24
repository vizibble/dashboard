import { cn } from '@/app/shared/utils/cn';

type ActiveSwitchProps = {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  /** What Active means, in words. */
  activeText: string;
  /** What Paused means, in words. */
  pausedText: string;
};

/** On/off for sending, saying in words what each state means. */
export function ActiveSwitch({ enabled, onChange, activeText, pausedText }: ActiveSwitchProps) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <div className="flex flex-col gap-0.5">
        <span id="active-switch-label" className="text-sm font-medium">
          {enabled ? 'Active' : 'Paused'}
        </span>
        <span className="text-muted-foreground text-sm">{enabled ? activeText : pausedText}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-labelledby="active-switch-label"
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
