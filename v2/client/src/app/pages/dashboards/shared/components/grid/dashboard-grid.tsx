import 'react-grid-layout/css/styles.css';

import type { ReactNode } from 'react';
import ReactGridLayout, {
  useContainerWidth,
  verticalCompactor,
  type LayoutItem as GridItem,
  type Layout,
} from 'react-grid-layout';

import { TABLET_BELOW_PX } from '@/app/pages/dashboards/shared/hooks/use-narrow-screen';
import {
  byPosition,
  GAP_PX,
  GRID_COLUMNS,
  ROW_HEIGHT_PX,
  stackedHeight,
  TABLET_COLUMNS,
  toTabletLayout,
  type LayoutItem,
} from '@/app/pages/dashboards/shared/lib/dashboard-layout';

/** Narrower than this (phones), widgets stack in one column in reading order. */
const STACK_BELOW_PX = 600;

/** Narrower than this (tablets), a 6-column view-only grid derived from the saved layout. */
/** Matches the database limit on widget height. */
const MAX_HEIGHT = 8;

/** Class of the element a widget is dragged by (the grip in its header). */
export const DRAG_HANDLE_CLASS = 'widget-drag-handle';

function toGridItem(item: LayoutItem): GridItem {
  return { i: item.id, x: item.x, y: item.y, w: item.width, h: item.height, maxH: MAX_HEIGHT };
}

function fromGridItem(item: GridItem): LayoutItem {
  return { id: item.i, x: item.x, y: item.y, width: item.w, height: item.h };
}

type DashboardGridProps<T extends LayoutItem> = {
  items: readonly T[];
  /** Drag (by the header grip) and resize (bottom-right corner). Desktop only. */
  editable: boolean;
  onLayoutChange?: (items: LayoutItem[]) => void;
  renderItem: (item: T) => ReactNode;
};

/**
 * The dashboard's 12-column grid. Widgets keep their saved x/y/width/height and float up
 * into empty space above them. On narrow screens they stack top-to-bottom, left-to-right.
 */
export function DashboardGrid<T extends LayoutItem>({
  items,
  editable,
  onLayoutChange,
  renderItem,
}: DashboardGridProps<T>) {
  const { width, containerRef, mounted } = useContainerWidth();

  // A zero width is a transient measurement (hidden tab, full-screen switch), not a phone.
  const stacked = width > 0 && width < STACK_BELOW_PX;

  const tablet = !stacked && width > 0 && width < TABLET_BELOW_PX;

  // Only the desktop grid edits the saved layout; the tablet grid is derived from it.
  const gridItems = tablet ? toTabletLayout(items) : items;

  return (
    <div ref={containerRef}>
      {mounted && stacked && (
        <div className="flex flex-col" style={{ gap: GAP_PX }}>
          {byPosition(items).map((item) => (
            <div key={item.id} style={{ height: stackedHeight(item.height) }}>
              {renderItem(item)}
            </div>
          ))}
        </div>
      )}
      {mounted && !stacked && (
        <ReactGridLayout
          width={width}
          layout={gridItems.map(toGridItem)}
          gridConfig={{
            cols: tablet ? TABLET_COLUMNS : GRID_COLUMNS,
            rowHeight: ROW_HEIGHT_PX,
            margin: [GAP_PX, GAP_PX],
            containerPadding: [0, 0],
          }}
          dragConfig={{
            enabled: editable && !tablet,
            handle: `.${DRAG_HANDLE_CLASS}`,
            // Buttons in the title row (notes, menu) stay clickable instead of starting a drag.
            cancel: 'button, a, input, [role="menuitem"]',
          }}
          resizeConfig={{ enabled: editable && !tablet }}
          compactor={verticalCompactor}
          onLayoutChange={(layout: Layout) => {
            if (!tablet) {
              onLayoutChange?.(layout.map(fromGridItem));
            }
          }}
        >
          {items.map((item) => (
            <div key={item.id}>{renderItem(item)}</div>
          ))}
        </ReactGridLayout>
      )}
    </div>
  );
}
