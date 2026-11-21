import { CaretDownIcon, CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, type ReactNode } from 'react';

import { Button } from '@/app/shared/components/ui/button';
import { cn } from '@/app/shared/utils/cn';

/** One guided section card in the report builder. */
export type ReportSectionCard<T extends string> = {
  id: T;
  title: string;
  /** Optional sections read "Optional" instead of "Done" once they have nothing missing. */
  optional?: boolean;
  /** Something in this section still blocks saving. */
  hasIssue: boolean;
  content: ReactNode;
};

function StatusMark({ complete, optional }: { complete: boolean; optional: boolean }) {
  if (complete) {
    return <CheckCircleIcon aria-hidden="true" weight="fill" className="size-5 shrink-0 text-emerald-600" />;
  }

  return (
    <CircleIcon
      aria-hidden="true"
      className={cn('size-5 shrink-0', optional ? 'text-muted-foreground' : 'text-amber-600')}
    />
  );
}

type SectionCardProps = {
  id: string;
  title: string;
  optional: boolean;
  complete: boolean;
  open: boolean;
  onToggle: () => void;
  /** Closes this card and opens the following one; null on the last card. */
  onNext: (() => void) | null;
  children: ReactNode;
};

function SectionCard({ id, title, optional, complete, open, onToggle, onNext, children }: SectionCardProps) {
  const headerId = `section-${id}-header`;

  const panelId = `section-${id}`;

  let statusText = 'Done';

  if (!complete) {
    statusText = 'Required';
  } else if (optional) {
    statusText = 'Optional';
  }

  return (
    <section
      id={`section-card-${id}`}
      className={cn(
        'bg-card scroll-mt-2 rounded-xl border transition-shadow duration-200',
        open && 'ring-ring/20 shadow-sm ring-1',
      )}
    >
      <h3 className="m-0">
        <button
          type="button"
          id={headerId}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          className="focus-visible:ring-ring hover:bg-muted/40 flex w-full items-start gap-3 rounded-xl px-4 py-3.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <StatusMark complete={complete} optional={optional} />
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="text-sm font-semibold">{title}</span>
            <span
              className={cn(
                'rounded-full px-1.5 text-[11px] font-medium',
                !complete && 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
                complete && optional && 'bg-muted text-muted-foreground',
                complete && !optional && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
              )}
            >
              {statusText}
            </span>
          </span>
          <CaretDownIcon
            aria-hidden="true"
            className={cn(
              'text-muted-foreground mt-0.5 size-4 shrink-0 transition-transform duration-200',
              open && 'rotate-180',
            )}
          />
        </button>
      </h3>

      {/* Height animates open and closed; MotionConfig turns it off for reduced-motion users. */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
            className="overflow-hidden"
          >
            <div
              id={panelId}
              role="region"
              aria-labelledby={headerId}
              tabIndex={-1}
              className="flex flex-col gap-4 border-t px-4 pt-4 pb-4 outline-none"
            >
              {children}
              {/* Moves on without saving; saving stays in the page header. */}
              {onNext && (
                <div className="flex justify-end">
                  <Button type="button" size="sm" onClick={onNext}>
                    Next
                  </Button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

type ReportSectionsProps<T extends string> = {
  sections: ReportSectionCard<T>[];
  openSections: ReadonlySet<T>;
  onToggle: (section: T) => void;
  /** Opens `next` and closes `from`, scrolling to `next`. */
  onNext: (next: T, from: T) => void;
  /** The section most recently brought into view on purpose. */
  revealed: { section: T; at: number } | null;
};

/**
 * The report as a short checklist: each part shows whether it's done and opens in place. Parts
 * open and close independently, in any order; Next moves to the following part.
 */
export function ReportSections<T extends string>({
  sections,
  openSections,
  onToggle,
  onNext,
  revealed,
}: ReportSectionsProps<T>) {
  const reduceMotion = useReducedMotion();

  // Wait one frame so the opening panel has mounted before scrolling to its card.
  useEffect(() => {
    if (!revealed) {
      return;
    }
    const frame = window.requestAnimationFrame(() =>
      document
        .getElementById(`section-card-${revealed.section}`)
        ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }),
    );

    return () => window.cancelAnimationFrame(frame);
  }, [revealed, reduceMotion]);

  return (
    <div className="flex flex-col gap-3">
      {sections.map((section, index) => {
        const next = sections[index + 1];

        return (
          <SectionCard
            key={section.id}
            id={section.id}
            title={section.title}
            optional={section.optional ?? false}
            complete={!section.hasIssue}
            open={openSections.has(section.id)}
            onToggle={() => onToggle(section.id)}
            onNext={next ? () => onNext(next.id, section.id) : null}
          >
            {section.content}
          </SectionCard>
        );
      })}
    </div>
  );
}
