import {
  ArrowsVerticalIcon,
  ChartLineIcon,
  CursorClickIcon,
  GaugeIcon,
  MinusIcon,
  PulseIcon,
  TableIcon,
  TextAlignLeftIcon,
  TextHIcon,
  type Icon,
} from '@phosphor-icons/react';
import type { ReportBlockType } from '@vizibble/shared/reports';

export const BLOCK_ICONS: Record<ReportBlockType, Icon> = {
  heading: TextHIcon,
  text: TextAlignLeftIcon,
  kpi: GaugeIcon,
  chart: ChartLineIcon,
  table: TableIcon,
  device_status: PulseIcon,
  button: CursorClickIcon,
  divider: MinusIcon,
  spacer: ArrowsVerticalIcon,
};

/** Palette order: text first, then data, then layout. */
export const BLOCK_GROUPS: { label: string; types: ReportBlockType[] }[] = [
  { label: 'Text', types: ['heading', 'text', 'button'] },
  { label: 'Data', types: ['kpi', 'chart', 'table', 'device_status'] },
  { label: 'Layout', types: ['divider', 'spacer'] },
];
