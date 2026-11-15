import { MagnifyingGlassIcon } from '@phosphor-icons/react';

import { Input } from '@/app/shared/components/ui/input';

/** Compact filter box shown in a detail-page section header. */
export function SectionSearch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="relative w-full sm:w-64">
      <MagnifyingGlassIcon
        size={14}
        className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
        aria-hidden="true"
      />
      <Input
        type="search"
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 pl-8 text-xs"
        aria-label={label}
      />
    </div>
  );
}
