import { WidgetBody } from '@/app/pages/dashboards/shared/components/grid/widget-body';
import { WidgetFrame } from '@/app/pages/dashboards/shared/components/grid/widget-frame';
import type { WidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import { widgetPixelSize } from '@/app/pages/dashboards/shared/lib/dashboard-layout';
import { showsUnitInTitle } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import { toPresentation } from '@/app/pages/dashboards/shared/lib/widget-preview';

type WidgetPreviewProps = Pick<WidgetEditor, 'values' | 'preview'>;

/**
 * The widget at the size it will have on the dashboard, drawn with sample readings.
 * It narrows to fit the panel; its height stays true to the grid rows.
 */
export function WidgetPreview({ values, preview: result }: WidgetPreviewProps) {
  const presentation = toPresentation(values);

  const showUnit = showsUnitInTitle(values.type) && values.show_unit !== false;

  const size = widgetPixelSize(values.width ?? 6, values.height ?? 2);

  return (
    <section aria-label="Preview" className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-muted-foreground text-xs font-medium">Preview</p>
        <p className="text-muted-foreground text-xs">Sample data</p>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <WidgetFrame
          title={values.title || 'Untitled widget'}
          unit={showUnit ? result.metric?.symbol : null}
          className="max-h-112 max-w-full shadow-sm"
          style={{ width: size.width, height: size.height }}
        >
          <WidgetBody
            presentation={presentation}
            result={result}
            isLoading={false}
            isError={false}
            noActivity="Shows your machines' own data once added."
          />
        </WidgetFrame>
      </div>
    </section>
  );
}
