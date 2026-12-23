import { useEffect } from 'react';
import { Link } from 'react-router-dom';

import {
  EditorGroup,
  EditorSection,
} from '@/app/pages/dashboards/shared/components/widget-editor/editor-section';
import {
  hasAppearanceFields,
  WidgetAppearanceFields,
} from '@/app/pages/dashboards/shared/components/widget-editor/widget-appearance-fields';
import { WidgetDataFields } from '@/app/pages/dashboards/shared/components/widget-editor/widget-data-fields';
import { WidgetPreview } from '@/app/pages/dashboards/shared/components/widget-editor/widget-preview';
import { WidgetTypeChips } from '@/app/pages/dashboards/shared/components/widget-editor/widget-type-chips';
import { useWidgetEditor } from '@/app/pages/dashboards/shared/hooks/use-widget-editor';
import { isNumericMetric, isRuleType } from '@/app/pages/dashboards/shared/lib/widget-capabilities';
import type { DashboardDetail, Widget } from '@/app/pages/dashboards/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { useToast } from '@/app/shared/hooks/use-toast';
import { pluralise } from '@/app/shared/utils/pluralise';

type WidgetEditorDialogProps = {
  dashboard: DashboardDetail;
  /** null = closed, 'new' = add, otherwise the widget to edit. */
  target: Widget | 'new' | null;
  onClose: () => void;
};

export function WidgetEditorDialog({ dashboard, target, onClose }: WidgetEditorDialogProps) {
  const editing = target !== null && target !== 'new' ? target : null;

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-suppress-toasts
        className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl"
      >
        {target !== null && (
          <WidgetEditorForm
            key={editing?.id ?? 'new'}
            dashboard={dashboard}
            editing={editing}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

type WidgetEditorFormProps = Omit<WidgetEditorDialogProps, 'target'> & { editing: Widget | null };

/** One screen: basic configuration, data settings, then optional appearance. The preview stays beside it. */
function WidgetEditorForm({ dashboard, editing, onClose }: WidgetEditorFormProps) {
  const {
    values,
    set,
    sources,
    sourceMode,
    error,
    isSaving,
    metrics,
    metric,
    isMetricsPending,
    aggregations,
    preview,
    chooseType,
    chooseMetric,
    chooseSourceMode,
    changeTimeRange,
    changeTitle,
    submit,
  } = useWidgetEditor({ dashboard, editing, onClose });

  const { dismiss } = useToast();

  // Clear any notification already on screen, so none sits over the editor.
  useEffect(() => dismiss(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const numericMetrics = metrics.filter(isNumericMetric);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <DialogHeader className="shrink-0 border-b px-6 py-4">
        <DialogTitle>{editing ? `Edit “${editing.title}”` : 'Add widget'}</DialogTitle>
        <DialogDescription className="sr-only">
          Choose what to monitor and a chart type, then set the data and appearance. The preview updates as
          you go.
        </DialogDescription>
      </DialogHeader>

      <div className="scrollbar-subtle grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:overflow-hidden">
        <div className="scrollbar-subtle space-y-8 px-6 py-5 lg:overflow-y-auto">
          <EditorGroup title="Basic configuration">
            {isRuleType(values.type) ? (
              <p className="text-muted-foreground text-sm">Uses the template&apos;s running rule.</p>
            ) : (
              <Field>
                <FieldLabel htmlFor="widget-metric" required>
                  What do you want to monitor?
                </FieldLabel>
                <Select value={values.metric_key} onValueChange={chooseMetric} disabled={isMetricsPending}>
                  <SelectTrigger id="widget-metric" className="w-full">
                    <SelectValue placeholder={isMetricsPending ? 'Loading…' : 'Select a reading'} />
                  </SelectTrigger>
                  <SelectContent>
                    {metrics.map((item) => (
                      <SelectItem key={item.key} value={item.key}>
                        {item.label}
                        {item.symbol ? ` (${item.symbol})` : ''}
                        <span className="text-muted-foreground ml-1 text-xs">
                          · {pluralise(item.device_count, 'machine')}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!isMetricsPending && metrics.length === 0 && (
                  <p className="text-muted-foreground text-xs">
                    No machines here send readings yet.{' '}
                    <Link to="/devices" className="underline underline-offset-4">
                      Connect a machine first
                    </Link>
                    .
                  </p>
                )}
              </Field>
            )}

            <Field>
              <FieldLabel>Chart type</FieldLabel>
              <WidgetTypeChips value={values.type} metrics={metrics} metric={metric} onChange={chooseType} />
            </Field>

            <Field>
              <FieldLabel htmlFor="widget-title" required>
                Widget title
              </FieldLabel>
              <Input
                id="widget-title"
                value={values.title}
                maxLength={160}
                onChange={(event) => changeTitle(event.target.value)}
                aria-invalid={Boolean(error && !values.title.trim())}
              />
            </Field>

            {values.type === 'map' && (
              <div className="grid gap-4">
                {(['latitude_metric', 'longitude_metric'] as const).map((key) => (
                  <Field key={key}>
                    <FieldLabel htmlFor={`widget-${key}`} required>
                      {key === 'latitude_metric' ? 'Latitude reading' : 'Longitude reading'}
                    </FieldLabel>
                    <Select value={values[key] ?? ''} onValueChange={(value) => set(key, value)}>
                      <SelectTrigger id={`widget-${key}`} className="w-full">
                        <SelectValue placeholder="Select a reading" />
                      </SelectTrigger>
                      <SelectContent>
                        {numericMetrics.map((item) => (
                          <SelectItem key={item.key} value={item.key}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                ))}
              </div>
            )}
          </EditorGroup>

          <EditorGroup title="Data settings">
            <WidgetDataFields
              dashboard={dashboard}
              values={values}
              set={set}
              metric={metric}
              aggregations={aggregations}
              sourceMode={sourceMode}
              sources={sources}
              chooseSourceMode={chooseSourceMode}
              changeTimeRange={changeTimeRange}
            />
          </EditorGroup>

          {hasAppearanceFields({ values, metric }) && (
            <EditorSection title="Appearance" hint="Optional">
              <WidgetAppearanceFields values={values} set={set} metric={metric} />
            </EditorSection>
          )}
        </div>

        <aside className="bg-muted/20 flex min-h-0 flex-col border-b px-6 py-5 max-lg:order-first max-lg:max-h-72 lg:border-b-0 lg:border-l">
          <WidgetPreview values={values} preview={preview} />
        </aside>
      </div>

      <DialogFooter className="bg-background shrink-0 items-center border-t px-6 py-4">
        {error && <FieldError className="sm:mr-auto">{error}</FieldError>}
        <Button type="button" variant="ghost" onClick={onClose} disabled={isSaving}>
          Cancel
        </Button>
        <Button type="submit" loading={isSaving} loadingText={editing ? 'Saving…' : 'Adding…'}>
          {editing ? 'Save widget' : 'Add widget'}
        </Button>
      </DialogFooter>
    </form>
  );
}
