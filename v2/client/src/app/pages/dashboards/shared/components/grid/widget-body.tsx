import { WarningCircleIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

import type { AnalyticsResult } from '@/app/pages/dashboards/shared/types';
import { WIDGET_COMPONENTS } from '@/app/pages/dashboards/shared/widgets/registry';
import { hasValues, type WidgetPresentation } from '@/app/pages/dashboards/shared/widgets/types';
import { Spinner } from '@/app/shared/components/ui/spinner';

type WidgetBodyProps = {
  presentation: WidgetPresentation;
  result: AnalyticsResult | undefined;
  isLoading: boolean;
  isError: boolean;
};

/** Picks the right state before handing data to a visualisation. Shared by the grid and the editor preview. */
export function WidgetBody({ presentation, result, isLoading, isError }: WidgetBodyProps) {
  if (!result) {
    if (isError) {
      return <WidgetMessage tone="error">Could not load data.</WidgetMessage>;
    }

    return <WidgetMessage>{isLoading ? <Spinner aria-label="Loading" /> : 'No data yet'}</WidgetMessage>;
  }
  if (result.error) {
    return <WidgetMessage tone="error">{result.error}</WidgetMessage>;
  }
  if (!result.metric) {
    return (
      <WidgetMessage>
        {result.missing.length > 0
          ? 'None of the selected devices record this parameter.'
          : 'No devices match this widget.'}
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

  return <View presentation={presentation} result={result} />;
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
