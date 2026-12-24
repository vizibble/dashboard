import { PlusIcon, TrashIcon } from '@phosphor-icons/react';

import type { WidgetInput } from '@/app/pages/dashboards/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import { ColorPicker } from '@/app/shared/components/ui/color-picker';
import { Input } from '@/app/shared/components/ui/input';

type Thresholds = NonNullable<WidgetInput['thresholds']>;

type ThresholdsEditorProps = {
  thresholds: Thresholds;
  onChange: (thresholds: Thresholds) => void;
};

export function ThresholdsEditor({ thresholds, onChange }: ThresholdsEditorProps) {
  const update = (index: number, patch: Partial<Thresholds[number]>) =>
    onChange(thresholds.map((item, i) => (i === index ? { ...item, ...patch } : item)));

  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Change colour at these values</legend>
      <div className="space-y-2">
        {thresholds.length > 0 && (
          <div aria-hidden="true" className="text-muted-foreground flex gap-2 text-xs">
            <span className="w-28">Value</span>
            <span>Colour</span>
            <span>Name</span>
          </div>
        )}
        {thresholds.map((threshold, index) => (
          // eslint-disable-next-line react/no-array-index-key -- rows have no identity until saved
          <div key={index} className="flex flex-wrap items-center gap-2">
            <Input
              type="number"
              aria-label="Threshold value"
              className="w-28 shrink-0"
              value={Number.isFinite(threshold.value) ? threshold.value : ''}
              onChange={(event) =>
                update(index, {
                  // Empty stays empty, so saving asks for it instead of storing 0.
                  value: event.target.value === '' ? Number.NaN : Number(event.target.value),
                })
              }
            />
            <ColorPicker
              variant="swatch"
              aria-label="Threshold colour"
              value={threshold.color}
              onChange={(color) => update(index, { color })}
            />
            <Input
              className="min-w-32 flex-1"
              aria-label="Threshold name"
              value={threshold.label ?? ''}
              maxLength={60}
              onChange={(event) => update(index, { label: event.target.value || null })}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Remove threshold"
              onClick={() => onChange(thresholds.filter((_, i) => i !== index))}
            >
              <TrashIcon aria-hidden="true" />
            </Button>
          </div>
        ))}
        {thresholds.length < 10 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...thresholds, { value: 0, color: '#f59e0b', label: null }])}
          >
            <PlusIcon aria-hidden="true" />
            Add threshold
          </Button>
        )}
      </div>
    </fieldset>
  );
}
