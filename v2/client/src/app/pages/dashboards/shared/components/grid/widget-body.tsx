import { WarningCircleIcon } from '@phosphor-icons/react';
import { Suspense, type ReactNode } from 'react';

import { isRuleType } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type { AnalyticsResult } from '@/app/pages/dashboards/shared/types';
import { WIDGET_COMPONENTS } from '@/app/pages/dashboards/shared/widgets/registry';
import { hasValues, type WidgetPresentation } from '@/app/pages/dashboards/shared/widgets/types';
import { Skeleton } from '@/app/shared/components/ui/skeleton';

type WidgetBodyProps = {
  presentation: WidgetPresentation;
  result: AnalyticsResult | undefined;
  isLoading: boolean;
  isError: boolean;
  /** Set where machine activity can't be loaded (preview, share link); shown instead of those widgets. */
  noActivity?: string;
};

/** Picks the right state before handing data to a visualisation. Shared by the grid and the editor preview. */
export function WidgetBody({ presentation, result, isLoading, isError, noActivity }: WidgetBodyProps) {
  if (noActivity && isRuleType(presentation.type)) {
    return <WidgetMessage>{noActivity}</WidgetMessage>;
  }
  if (!result) {
    if (isError) {
      return <WidgetMessage tone="error">Could not load data.</WidgetMessage>;
    }

    return isLoading ? <WidgetSkeleton /> : <WidgetMessage>No data yet</WidgetMessage>;
  }
  if (result.error) {
    return <WidgetMessage tone="error">{result.error}</WidgetMessage>;
  }
  if (!result.metric) {
    return (
      <WidgetMessage>
        {result.missing.length > 0
          ? 'None of the selected machines send this reading.'
          : 'No machines match this widget.'}
      </WidgetMessage>
    );
  }
  if (!hasValues(result)) {
    return (
      <WidgetMessage>
        {presentation.aggregation === 'latest' ? 'No readings received yet.' : 'No readings in this period.'}
      </WidgetMessage>
    );
  }
  const View = WIDGET_COMPONENTS[presentation.type];

  return (
    <Suspense fallback={<WidgetSkeleton />}>
      <View presentation={presentation} result={result} />
    </Suspense>
  );
}

function WidgetMessage({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return (
    <div
      className={
        tone === 'error'
          ? 'text-destructive flex h-full items-center justify-center gap-1.5 px-2 text-center text-sm'
          : 'text-muted-foreground flex h-full items-center justify-center px-2 text-center text-sm'
      }
    >
      {tone === 'error' && <WarningCircleIcon size={16} aria-hidden="true" className="shrink-0" />}
      {children}
    </div>
  );
}

/** Placeholder shaped like a chart, so the widget doesn't jump when data arrives. */
function WidgetSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex h-full flex-col justify-end gap-2 pb-1">
      <Skeleton className="h-3 w-1/3" />
      <Skeleton className="min-h-0 w-full flex-1 rounded-md" />
    </div>
  );
}
