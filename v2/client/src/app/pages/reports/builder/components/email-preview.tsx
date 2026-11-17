import { DesktopIcon, DeviceMobileIcon, EnvelopeSimpleIcon, WarningIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { ReportBuilder } from '@/app/pages/reports/builder/hooks/use-report-builder';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { ApiClientError } from '@/app/shared/utils/api-request';
import { cn } from '@/app/shared/utils/cn';
import { getErrorMessage } from '@/app/shared/utils/error-message';

const WIDTHS = {
  desktop: { width: 'w-full max-w-[680px]', label: 'Desktop', icon: DesktopIcon },
  mobile: { width: 'w-[375px] max-w-full', label: 'Mobile', icon: DeviceMobileIcon },
} as const;

type Width = keyof typeof WIDTHS;

function WidthToggle({ value, onChange }: { value: Width; onChange: (value: Width) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Preview width"
      className="bg-muted hidden rounded-md p-0.5 sm:inline-flex"
    >
      {(Object.keys(WIDTHS) as Width[]).map((key) => {
        const { label, icon: Icon } = WIDTHS[key];

        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={value === key}
            onClick={() => onChange(key)}
            className={cn(
              'focus-visible:ring-ring inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
              value === key
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

type EmailPreviewProps = Pick<ReportBuilder, 'preview'> & {
  incompleteBlocks: number;
  /** Position of the selected block among the blocks shown in the preview, or -1. */
  selectedIndex: number;
  onSelectBlock: (index: number) => void;
};

/** The email exactly as the server renders it, with live data, in a sandboxed frame. */
export function EmailPreview({ preview, incompleteBlocks, selectedIndex, onSelectBlock }: EmailPreviewProps) {
  const [width, setWidth] = useState<Width>('desktop');

  const { rendered, isPending, isUpdating, isError, error, retry } = preview;

  return (
    <section aria-labelledby="preview-heading" className="flex min-h-0 w-full flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="preview-heading" className="text-sm font-semibold">
            Preview
          </h2>
          <span className="text-muted-foreground hidden text-xs xl:inline">Click a block to edit it</span>
          {isUpdating && (
            <span role="status" className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
              <Spinner className="size-3" /> Updating
            </span>
          )}
        </div>
        <WidthToggle value={width} onChange={setWidth} />
      </div>

      {rendered && (
        <dl className="bg-card grid gap-1 rounded-lg border px-3 py-2 text-xs sm:grid-cols-[auto_1fr] sm:gap-x-3">
          <dt className="text-muted-foreground">Subject</dt>
          <dd className="truncate font-medium">{rendered.subject}</dd>
          <dt className="text-muted-foreground">Data for</dt>
          <dd>{rendered.period_label}</dd>
        </dl>
      )}

      {(incompleteBlocks > 0 || (rendered?.warnings.length ?? 0) > 0) && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          <WarningIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            {incompleteBlocks > 0 && (
              <p>
                {incompleteBlocks === 1 ? '1 block is' : `${incompleteBlocks} blocks are`} incomplete and left
                out of the preview.
              </p>
            )}
            {rendered?.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </div>
        </div>
      )}

      <div className="bg-muted/50 flex min-h-0 flex-1 justify-center overflow-hidden rounded-lg border p-2 sm:p-4">
        <PreviewBody
          html={rendered?.html}
          isPending={isPending}
          isError={isError && !rendered}
          error={error}
          retry={retry}
          widthClass={WIDTHS[width].width}
          selectedIndex={selectedIndex}
          onSelectBlock={onSelectBlock}
        />
      </div>
    </section>
  );
}

// Hover and selection outlines drawn inside the email, matching the app's focus colour.
const FRAME_STYLE = `
  .vz-block { cursor: pointer; }
  .vz-block:hover { outline: 2px dashed rgba(63,175,213,.55); outline-offset: -2px; }
  .vz-block.vz-selected { outline: 2px solid #3fafd5; outline-offset: -2px; }
`;

const blockIndexOf = (element: Element | null) => {
  const match = element?.closest('[class*="vz-block-"]')?.className.match(/vz-block-(\d+)/);

  return match ? Number(match[1]) : null;
};

type PreviewFrameProps = {
  html: string;
  widthClass: string;
  selectedIndex: number;
  onSelectBlock: (index: number) => void;
};

/**
 * The email in a frame that can't run scripts. The builder reaches into it (same origin, no
 * scripts) to make each block clickable and to outline the selected one.
 */
function PreviewFrame({ html, widthClass, selectedIndex, onSelectBlock }: PreviewFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);

  const onSelectRef = useRef(onSelectBlock);

  // The frame's click listener is attached once on load; it reads the latest callback from here.
  useEffect(() => {
    onSelectRef.current = onSelectBlock;
  }, [onSelectBlock]);

  const markSelected = useCallback(() => {
    const document = frameRef.current?.contentDocument;

    document?.querySelectorAll('.vz-selected').forEach((element) => element.classList.remove('vz-selected'));
    if (selectedIndex >= 0) {
      document
        ?.querySelectorAll(`.vz-block-${selectedIndex}`)
        .forEach((element) => element.classList.add('vz-selected'));
    }
  }, [selectedIndex]);

  useEffect(markSelected, [markSelected]);

  const onLoad = () => {
    const document = frameRef.current?.contentDocument;

    if (!document) {
      return;
    }
    const style = document.createElement('style');

    style.textContent = FRAME_STYLE;
    document.head.append(style);
    document.addEventListener('click', (event) => {
      // Links and buttons in a preview shouldn't navigate; a click selects the block instead.
      event.preventDefault();
      const index = blockIndexOf(event.target instanceof Element ? event.target : null);

      if (index !== null) {
        onSelectRef.current(index);
      }
    });
    markSelected();
  };

  return (
    <iframe
      ref={frameRef}
      title="Email preview"
      srcDoc={html}
      onLoad={onLoad}
      // Same origin lets the builder add click handling; without allow-scripts the email itself runs nothing.
      sandbox="allow-same-origin"
      className={cn('h-full rounded-md bg-white shadow-sm transition-[width]', widthClass)}
    />
  );
}

function PreviewBody({
  html,
  isPending,
  isError,
  error,
  retry,
  widthClass,
  selectedIndex,
  onSelectBlock,
}: {
  html: string | undefined;
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  retry: () => void;
  widthClass: string;
  selectedIndex: number;
  onSelectBlock: (index: number) => void;
}) {
  // The server refuses only drafts it can't build yet; that is a normal state, not a failure.
  if (isError && error instanceof ApiClientError && error.status === 400) {
    return (
      <EmptyState
        icon={EnvelopeSimpleIcon}
        title="Your email will appear here"
        description="Add a heading, a number or a chart to start building it."
      />
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't update the preview"
        message={getErrorMessage(error, 'Check your connection and try again.')}
        onRetry={retry}
      />
    );
  }

  if (isPending || !html) {
    return <Skeleton className={cn('h-full rounded-md', widthClass)} />;
  }

  return (
    <PreviewFrame
      html={html}
      widthClass={widthClass}
      selectedIndex={selectedIndex}
      onSelectBlock={onSelectBlock}
    />
  );
}
