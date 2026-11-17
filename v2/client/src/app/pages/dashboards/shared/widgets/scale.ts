import { thresholdColor } from '@/app/pages/dashboards/shared/lib/format';
import type { WidgetPresentation } from '@/app/pages/dashboards/shared/widgets/types';

/** Shared maths for widgets that fill against a range: thermometer, tank level and bar gauge. */

const DEFAULT_MIN = 0;

const DEFAULT_MAX = 100;

/** The configured range, falling back to 0–100. A reversed or empty range is corrected. */
export function valueRange(presentation: Pick<WidgetPresentation, 'min_value' | 'max_value'>) {
  const min = presentation.min_value ?? DEFAULT_MIN;

  const max = presentation.max_value ?? DEFAULT_MAX;

  if (min === max) {
    return { min, max: min + 1 };
  }

  return min < max ? { min, max } : { min: max, max: min };
}

/** How full the range is, from 0 to 1. Values outside the range are held at its ends. */
export function fillFraction(value: number, range: { min: number; max: number }) {
  return Math.min(Math.max((value - range.min) / (range.max - range.min), 0), 1);
}

/** Threshold colour first, then the widget's own colour, then the theme's first series colour. */
export function fillColor(
  value: number | null,
  presentation: Pick<WidgetPresentation, 'thresholds' | 'color'>,
) {
  return (
    (value !== null && thresholdColor(value, presentation.thresholds)) ||
    presentation.color ||
    'var(--chart-1)'
  );
}

/** Threshold positions inside the range, as fractions, for tick marks. */
export function thresholdMarks(
  presentation: Pick<WidgetPresentation, 'thresholds'>,
  range: { min: number; max: number },
) {
  return presentation.thresholds
    .filter((threshold) => threshold.value > range.min && threshold.value < range.max)
    .map((threshold) => ({ ...threshold, at: fillFraction(threshold.value, range) }));
}
