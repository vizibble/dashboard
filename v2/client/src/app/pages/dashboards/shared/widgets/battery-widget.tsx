import { LightningIcon } from '@phosphor-icons/react';

import { formatValue, formatValueParts, thresholdColor } from '@/app/pages/dashboards/shared/lib/format';
import { fillFraction, valueRange } from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { ValueText } from '@/app/pages/dashboards/shared/widgets/value-text';

const SEGMENTS = 5;

const LOW_CHARGE = 0.2;

const MEDIUM_CHARGE = 0.4;

/**
 * Configured thresholds and colour win. Otherwise a battery reads the way people expect:
 * red when nearly empty, amber when getting low, green when healthy.
 */
function chargeColor(value: number | null, fraction: number, presentation: WidgetViewProps['presentation']) {
  const configured = (value !== null && thresholdColor(value, presentation.thresholds)) || presentation.color;

  if (configured) {
    return configured;
  }
  if (fraction < LOW_CHARGE) {
    return 'var(--destructive)';
  }

  return fraction < MEDIUM_CHARGE ? 'oklch(0.75 0.16 75)' : 'oklch(0.65 0.16 150)';
}

/** Charge left as a segmented battery, with the share of the range and the raw reading beside it. */
export function BatteryWidget({ presentation, result }: WidgetViewProps) {
  const reading = result.values[0]?.value;

  const value = typeof reading === 'number' ? reading : null;

  const range = valueRange(presentation);

  const fraction = value === null ? 0 : fillFraction(value, range);

  const color = chargeColor(value, fraction, presentation);

  const percent = value === null ? '—' : String(Math.round(fraction * 100));

  const raw = formatValueParts(value, result.metric, presentation);

  // A reading already in percent would only repeat the headline.
  const showReading = value !== null && raw.unit !== '%';

  return (
    <div
      className="@container flex h-full items-center gap-4"
      role="img"
      aria-label={`${presentation.title}: ${percent}% charge (${formatValue(value, result.metric, presentation)})`}
    >
      <div className="flex h-full max-h-16 min-h-8 w-[min(55%,9rem)] shrink-0 items-center">
        <div className="border-foreground/25 relative flex h-full flex-1 gap-0.5 rounded-md border-2 p-0.5">
          {Array.from({ length: SEGMENTS }, (_, index) => {
            const segmentFill = Math.min(Math.max(fraction * SEGMENTS - index, 0), 1);

            return (
              <div key={index} className="bg-muted relative flex-1 overflow-hidden rounded-[3px]">
                <div
                  className="absolute inset-y-0 left-0 transition-[width] duration-500 ease-out"
                  style={{ width: `${segmentFill * 100}%`, background: color }}
                />
              </div>
            );
          })}
          {value !== null && fraction < LOW_CHARGE && (
            <LightningIcon
              weight="fill"
              size={16}
              aria-hidden="true"
              className="text-foreground/70 absolute inset-0 m-auto"
            />
          )}
        </div>
        <div className="bg-foreground/25 h-1/3 w-1 shrink-0 rounded-r-sm" />
      </div>
      <div className="min-w-0 space-y-1">
        <ValueText
          text={percent}
          unit={value === null ? null : '%'}
          color={value === null ? null : color}
          size="lg"
        />
        {showReading && (
          <p className="text-muted-foreground truncate text-xs tabular-nums">
            {raw.text}
            {raw.unit && ` ${raw.unit}`}
          </p>
        )}
      </div>
    </div>
  );
}
