import type { Tool } from '@/mcp/server/define-tool';

import { tools as activity } from './activity/tools';
import { tools as alerts } from './alerts/tools';
import { tools as analytics } from './analytics/tools';
import { tools as context } from './context/tools';
import { tools as dashboards } from './dashboards/tools';
import { tools as devices } from './devices/tools';
import { tools as jobCards } from './job-cards/tools';
import { tools as lists } from './lists/tools';
import { tools as locations } from './locations/tools';
import { tools as organisation } from './organisation/tools';
import { tools as reports } from './reports/tools';
import { tools as skills } from './skills/tools';
import { tools as telemetry } from './telemetry/tools';
import { tools as templates } from './templates/tools';

export type Module = { name: string; tools: Tool[] };

/** Every domain Vera offers. Adding one is a new folder plus one line here. */
export const modules: Module[] = [
  { name: 'organisation', tools: organisation },
  { name: 'locations', tools: locations },
  { name: 'devices', tools: devices },
  { name: 'telemetry', tools: telemetry },
  { name: 'analytics', tools: analytics },
  { name: 'activity', tools: activity },
  { name: 'context', tools: context },
  { name: 'job-cards', tools: jobCards },
  { name: 'lists', tools: lists },
  { name: 'templates', tools: templates },
  { name: 'dashboards', tools: dashboards },
  { name: 'alerts', tools: alerts },
  { name: 'reports', tools: reports },
  { name: 'skills', tools: skills },
];
