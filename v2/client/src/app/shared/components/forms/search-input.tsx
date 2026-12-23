import { MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react';
import type * as React from 'react';

import { Input } from '@/app/shared/components/ui/input';
import { cn } from '@/app/shared/utils/cn';

type SearchInputProps = Omit<React.ComponentProps<typeof Input>, 'type' | 'value' | 'size'> & {
  value: string;
  /** `compact` suits filter bars and section headers. */
  size?: 'default' | 'compact';
  /** Shows a clear button while there is text. */
  onClear?: () => void;
  /** Classes for the wrapper, e.g. its width. */
  containerClassName?: string;
};

/** The one search box: leading search icon and an optional clear button. */
export function SearchInput({
  value,
  size = 'default',
  onClear,
  containerClassName,
  className,
  disabled,
  ...props
}: SearchInputProps) {
  const compact = size === 'compact';

  return (
    <div className={cn('relative min-w-0 flex-1', containerClassName)}>
      <MagnifyingGlassIcon
        size={compact ? 14 : 16}
        aria-hidden="true"
        className={cn(
          'text-muted-foreground pointer-events-none absolute top-1/2 -translate-y-1/2',
          compact ? 'left-2.5' : 'left-3',
        )}
      />

      <Input
        type="text"
        value={value}
        disabled={disabled}
        className={cn(compact ? 'h-8 pl-8 text-sm' : 'pl-9', onClear && 'pr-8', className)}
        {...props}
      />

      {onClear && value && !disabled && (
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear search"
          className="text-muted-foreground hover:bg-muted hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5"
        >
          <XIcon size={14} />
        </button>
      )}
    </div>
  );
}
