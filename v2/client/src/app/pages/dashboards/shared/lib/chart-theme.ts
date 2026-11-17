const SERIES_TOKENS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5'] as const;

const COLOR_PROBE_SIZE = 1;

const INVALID_COLOR_SENTINEL = '#010203';

let canvasContext: CanvasRenderingContext2D | null | undefined;

export type ChartTheme = {
  series: string[];
  text: string;
  muted: string;
  border: string;
  background: string;
};

function getCanvasContext(): CanvasRenderingContext2D | null {
  if (canvasContext !== undefined) {
    return canvasContext;
  }

  if (typeof document === 'undefined') {
    return null;
  }

  try {
    canvasContext = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    });
  } catch {
    canvasContext = null;
  }

  return canvasContext;
}

function clampAlpha(alpha: number): number {
  if (!Number.isFinite(alpha)) {
    return 1;
  }

  return Math.min(1, Math.max(0, alpha));
}

/**
 * Converts a CSS colour into an RGBA string.
 *
 * Canvas resolves CSS colour formats such as:
 * - Hex
 * - RGB / RGBA
 * - HSL / HSLA
 * - CSS colour functions supported by the browser
 *
 * Returns the original value if conversion is unavailable.
 */
function toRgba(color: string, alpha?: number): string {
  if (!color) {
    return color;
  }

  const context = getCanvasContext();

  if (!context) {
    return color;
  }

  try {
    context.clearRect(0, 0, COLOR_PROBE_SIZE, COLOR_PROBE_SIZE);

    // Invalid canvas colours retain their previous fillStyle.
    context.fillStyle = INVALID_COLOR_SENTINEL;
    context.fillStyle = color;

    if (context.fillStyle === INVALID_COLOR_SENTINEL) {
      return color;
    }

    context.fillRect(0, 0, COLOR_PROBE_SIZE, COLOR_PROBE_SIZE);

    const [red, green, blue, originalAlpha] = context.getImageData(
      0,
      0,
      COLOR_PROBE_SIZE,
      COLOR_PROBE_SIZE,
    ).data;

    const resolvedAlpha = alpha === undefined ? (originalAlpha ?? 255) / 255 : clampAlpha(alpha);

    return `rgba(${red}, ${green}, ${blue}, ${resolvedAlpha.toFixed(3)})`;
  } catch {
    return color;
  }
}

/**
 * Resolves a CSS custom property from the document root.
 *
 * Values are intentionally read at call time rather than cached,
 * allowing light and dark theme changes to take effect.
 */
function getThemeToken(name: string): string {
  if (typeof document === 'undefined') {
    return '';
  }

  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  return value ? toRgba(value) : '';
}

/**
 * Reads the current dashboard chart theme.
 */
export function readChartTheme(): ChartTheme {
  return {
    series: SERIES_TOKENS.map(getThemeToken),
    text: getThemeToken('--foreground'),
    muted: getThemeToken('--muted-foreground'),
    border: getThemeToken('--border'),
    background: getThemeToken('--card'),
  };
}

/**
 * Overrides the alpha channel of a CSS colour.
 */
export function withAlpha(color: string, alpha: number): string {
  return toRgba(color, alpha);
}
