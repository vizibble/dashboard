import { cn } from '@/app/shared/utils/cn';

const MOBILE_VIEWS = [
  { id: 'edit', label: 'Edit' },
  { id: 'preview', label: 'Preview' },
] as const;

/** Which pane shows on small screens. */
export type MobileView = (typeof MOBILE_VIEWS)[number]['id'];

/** Small screens: switch between editing the report and seeing the email. */
export function MobileViewSwitch({
  value,
  onChange,
}: {
  value: MobileView;
  onChange: (view: MobileView) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Show" className="bg-muted grid grid-cols-2 rounded-lg p-1 lg:hidden">
      {MOBILE_VIEWS.map((view) => (
        <button
          key={view.id}
          type="button"
          role="radio"
          aria-checked={value === view.id}
          onClick={() => onChange(view.id)}
          className={cn(
            'focus-visible:ring-ring rounded-md py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
            value === view.id ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground',
          )}
        >
          {view.label}
        </button>
      ))}
    </div>
  );
}
