import { HexColorInput, HexColorPicker } from 'react-colorful';

import { Button } from '@/app/shared/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/app/shared/components/ui/popover';
import { cn } from '@/app/shared/utils/cn';

/** Common status and series colours, so a good colour is one click away. */
const DEFAULT_SWATCHES = [
  '#16a34a',
  '#f59e0b',
  '#dc2626',
  '#2563eb',
  '#3fafd5',
  '#0d9488',
  '#7c3aed',
  '#64748b',
];

type ColorPickerProps = {
  id?: string;
  /** A hex colour such as "#3fafd5". */
  value: string;
  onChange: (value: string) => void;
  /** `swatch` shows only the colour, for tight rows; `default` also shows the hex code. */
  variant?: 'default' | 'swatch';
  swatches?: readonly string[];
  disabled?: boolean;
  'aria-label'?: string;
  className?: string;
};

/** A colour picker in a popover: a picking area, a hex field and quick swatches. */
export function ColorPicker({
  id,
  value,
  onChange,
  variant = 'default',
  swatches = DEFAULT_SWATCHES,
  disabled,
  'aria-label': ariaLabel = 'Colour',
  className,
}: ColorPickerProps) {
  const swatch = (
    <span
      aria-hidden="true"
      className="ring-border size-4 shrink-0 rounded-sm ring-1 ring-inset"
      style={{ background: value }}
    />
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          size={variant === 'swatch' ? 'icon' : 'default'}
          disabled={disabled}
          aria-label={`${ariaLabel}: ${value}`}
          className={cn(
            variant === 'default' && 'justify-start gap-2 font-mono text-sm uppercase',
            className,
          )}
        >
          {swatch}
          {variant === 'default' && value}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-56 space-y-3 p-3">
        <HexColorPicker color={value} onChange={onChange} style={{ width: '100%', height: '9rem' }} />
        <div className="flex items-center gap-2">
          {swatch}
          <HexColorInput
            color={value}
            onChange={onChange}
            prefixed
            aria-label={`${ariaLabel} hex code`}
            className="border-input focus-visible:border-ring focus-visible:ring-ring/50 h-8 w-full min-w-0 rounded-md border bg-transparent px-2 font-mono text-sm uppercase outline-none focus-visible:ring-[3px]"
          />
        </div>
        <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Suggested colours">
          {swatches.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={color}
              aria-pressed={color.toLowerCase() === value.toLowerCase()}
              onClick={() => onChange(color)}
              className="ring-border aria-pressed:ring-foreground focus-visible:ring-ring size-5 rounded-sm ring-1 outline-none ring-inset focus-visible:ring-2 aria-pressed:ring-2"
              style={{ background: color }}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
