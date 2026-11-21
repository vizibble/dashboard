import type { Widget, WidgetLayoutInput } from '@/app/pages/dashboards/shared/types';

/** A widget's place on the 12-column grid. */
export type LayoutItem = Pick<Widget, 'id' | 'x' | 'y' | 'width' | 'height'>;

/** One grid row: matches the dashboard's 9.5rem rows. */
export const ROW_HEIGHT_PX = 152;

export const GAP_PX = 16;

/** The height of a widget that spans a number of rows. */
export function stackedHeight(rows: number) {
  return rows * ROW_HEIGHT_PX + (rows - 1) * GAP_PX;
}

/** A typical dashboard width, used to show a widget at the shape it will have on the grid. */
const REFERENCE_DASHBOARD_PX = 1200;

/** A widget's size in pixels on a typical dashboard, so a preview can match what the grid will show. */
export function widgetPixelSize(columns: number, rows: number) {
  const columnPx = (REFERENCE_DASHBOARD_PX - (GRID_COLUMNS - 1) * GAP_PX) / GRID_COLUMNS;

  return { width: columns * columnPx + (columns - 1) * GAP_PX, height: stackedHeight(rows) };
}

export const GRID_COLUMNS = 12;

/** Columns used on tablets, where 12 columns would make small widgets unreadable. */
export const TABLET_COLUMNS = 6;

/**
 * The saved desktop layout re-flowed for tablets: widgets in reading order, small ones taking
 * half the row and wide ones the full row, packed left to right with no gaps.
 * View-only; never saved.
 */
export function toTabletLayout<T extends LayoutItem>(items: readonly T[]): T[] {
  const placed: T[] = [];

  let x = 0;

  let y = 0;

  let rowHeight = 0;

  for (const item of byPosition(items)) {
    // Snap to halves and full rows so tablet rows always pair up evenly.
    const width = item.width >= GRID_COLUMNS / 2 ? TABLET_COLUMNS : TABLET_COLUMNS / 2;

    if (x + width > TABLET_COLUMNS) {
      y += rowHeight;
      x = 0;
      rowHeight = 0;
    }
    placed.push({ ...item, x, y, width });
    x += width;
    rowHeight = Math.max(rowHeight, item.height);
  }

  return placed;
}

/** Reading order: top to bottom, then left to right. Used for the stacked phone layout. */
export function byPosition<T extends Pick<LayoutItem, 'x' | 'y'>>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Widgets with unsaved layout changes applied. Widgets added while editing keep their saved place. */
export function applyLayoutDraft(widgets: Widget[], draft: LayoutItem[]): Widget[] {
  const byId = new Map(draft.map((item) => [item.id, item]));

  return widgets.map((widget) => {
    const item = byId.get(widget.id);

    return item ? { ...widget, x: item.x, y: item.y, width: item.width, height: item.height } : widget;
  });
}

/** Keeps only the placement fields of each widget. */
export function toLayoutItems(widgets: readonly LayoutItem[]): LayoutItem[] {
  return widgets.map(({ id, x, y, width, height }) => ({ id, x, y, width, height }));
}

/** Resizing from the keyboard: a wider widget slides left rather than overflowing the grid. */
export function resizeLayoutItem(
  items: LayoutItem[],
  id: string,
  size: { width?: number; height?: number },
): LayoutItem[] {
  return items.map((item) => {
    if (item.id !== id) {
      return item;
    }
    const width = size.width ?? item.width;

    return {
      ...item,
      width,
      height: size.height ?? item.height,
      x: Math.min(item.x, GRID_COLUMNS - width),
    };
  });
}

/** Request body for saving widget positions. */
export function toLayoutInput(items: LayoutItem[]): WidgetLayoutInput {
  return { widgets: toLayoutItems(items) };
}
