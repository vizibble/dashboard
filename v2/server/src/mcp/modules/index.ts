import type { Tool } from '@/mcp/mcp/define-tool';

import { tools as alerts } from './alerts/tools';
import { tools as analysis } from './analysis/tools';
import { tools as dashboards } from './dashboards/tools';
import { tools as devices } from './devices/tools';
import { tools as locations } from './locations/tools';
import { tools as organisations } from './organisations/tools';
import { tools as reports } from './reports/tools';
import { tools as telemetry } from './telemetry/tools';
import { tools as templates } from './templates/tools';
import { tools as workspace } from './workspace/tools';

export type Module = { name: string; tools: Tool[] };

/** Every domain Vera offers. Adding one is a new folder plus one line here. */
export const modules: Module[] = [
  { name: 'organisations', tools: organisations },
  { name: 'locations', tools: locations },
  { name: 'devices', tools: devices },
  { name: 'telemetry', tools: telemetry },
  { name: 'analysis', tools: analysis },
  { name: 'templates', tools: templates },
  { name: 'dashboards', tools: dashboards },
  { name: 'alerts', tools: alerts },
  { name: 'reports', tools: reports },
  { name: 'workspace', tools: workspace },
];
