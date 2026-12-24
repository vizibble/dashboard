import { CaretRightIcon } from '@phosphor-icons/react';
import { useId, type ReactNode } from 'react';

type EditorGroupProps = {
  title: string;
  children: ReactNode;
};

/** A group of settings that is always visible. */
export function EditorGroup({ title, children }: EditorGroupProps) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h3 id={headingId} className="text-sm font-semibold">
        {title}
      </h3>
      {children}
    </section>
  );
}

type EditorSectionProps = {
  title: string;
  /** Shown next to the title while the section is collapsed. */
  hint?: string;
  children: ReactNode;
};

/** A group of optional settings, collapsed by default. */
export function EditorSection({ title, hint, children }: EditorSectionProps) {
  return (
    <details className="group border-t pt-4">
      <summary className="hover:text-foreground focus-visible:ring-ring flex cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-semibold outline-none focus-visible:ring-2 [&::-webkit-details-marker]:hidden">
        <CaretRightIcon
          size={14}
          weight="bold"
          aria-hidden="true"
          className="text-muted-foreground transition-transform group-open:rotate-90"
        />
        {title}
        {hint && <span className="text-muted-foreground text-xs font-normal">{hint}</span>}
      </summary>
      <div className="pt-4">{children}</div>
    </details>
  );
}
