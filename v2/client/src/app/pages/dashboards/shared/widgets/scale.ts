import type { WidgetPresentation } from '@/app/pages/dashboards/shared/widgets/types';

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
