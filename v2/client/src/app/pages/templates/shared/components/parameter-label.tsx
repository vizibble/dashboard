import { cn } from '@/app/shared/utils/cn';

type ParameterLabelProps = {
  label: string;
  symbol?: string | null;
  unit?: string | null;
  className?: string;
};

/** A field's name with its unit, e.g. "Oil temperature °C". */
export function ParameterLabel({ label, symbol, unit, className }: ParameterLabelProps) {
  const displayUnit = symbol && unit && symbol !== unit ? `${unit} (${symbol})` : unit || symbol;

  return (
    <div className={cn('flex min-w-0 items-baseline gap-2', className)}>
      <span className="text-foreground truncate text-sm font-medium">{label}</span>
      {displayUnit && <span className="text-muted-foreground shrink-0 text-sm">{displayUnit}</span>}
    </div>
  );
}
