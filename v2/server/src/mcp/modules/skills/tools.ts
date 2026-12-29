import { z } from 'zod';

import { defineTool } from '@/mcp/server/define-tool';

/**
 * Step-by-step guides the model loads only when a question needs one, so they cost nothing the
 * rest of the time. Written for any device (machine, meter, tank, room): the steps say what to
 * check, and what a device doesn't have is skipped.
 */
const skills = {
  investigate_change: {
    use: 'why something stopped, failed, rose, fell or behaved differently',
    steps: [
      'Fix the device and the time. If the time is unknown, find it with find_unusual over 7d.',
      'find_unusual on the device around that time, without metric_keys, to see everything that moved and in what order.',
      'If the device has a running rule: get_activity for the same time, for stops and their recorded reasons.',
      'get_context for what changed just before (operator, item, batch, setting) and list_alert_events if an alert covers it.',
      'If one metric seems to lead, check it with relate_metrics over a longer period.',
      'Answer in time order: what happened first, what followed, the recorded reason if any. Separate what the data shows from what is only possible, and say what to check on site. If no reason is recorded, offer to record it.',
    ],
  },
  period_summary: {
    use: 'a shift, day, week or month summary, handover or morning check',
    steps: [
      'device_health for what is offline or silent.',
      'compare_performance for the devices or location with compare_previous. Skip it if none has a running rule.',
      'query_metrics with compare_previous for the main readings: increase for running totals, avg and max for the rest.',
      'find_unusual for the location, and list_alerts for what is firing.',
      'Answer: one line overall, then the biggest change against before, the top losses, what is offline, and at most three things to look at. Leave out what was normal.',
    ],
  },
  compare_devices: {
    use: 'ranking or comparing devices, locations, shifts, days, operators, items or batches',
    steps: [
      'Compare like with like: same metric, same unit, same period. If templates differ, say so.',
      'Running time, output or OEE: compare_performance, grouped by device, day, shift or context.',
      'Any other reading: query_metrics, one query per metric, grouped by device.',
      'If running hours or output differ a lot, compare per hour or per unit with relate_metrics, not totals.',
      'Answer: best and worst with figures, the gap, and the largest visible difference behind it. Name devices left out for missing data.',
    ],
  },
  review_consumption: {
    use: 'energy, water, gas, air, fuel or material use, waste, or use per unit made',
    steps: [
      'list_device_metrics to find the meter. running_total metrics use increase; a rate such as kW uses avg and max.',
      'query_metrics with compare_previous for the total per device.',
      'get_telemetry with bucket_size 1h or 1d to see when it is used.',
      'If output or running time is recorded: relate_metrics with the meter as x and the output counter as y, for use per unit.',
      'If the device has a running rule, compare use in idle and off hours: use while nothing runs is the first saving to look for.',
      'Answer with the total, the change, use per unit, and when it peaks. Give money only if the user gives a tariff.',
    ],
  },
  build_from_description: {
    use: 'making or reworking a dashboard, email report or alert from a description',
    steps: [
      'Find what it covers with find_anything, then list_device_metrics for what is recorded there. Match the words to those metrics. If something asked for is not recorded, say so and build the rest. Ask only what cannot be guessed, such as an alert limit nobody gave.',
      'If something close exists (list_dashboards, list_reports or list_alerts), offer to change it instead of making a second one.',
      'Dashboard: create_dashboard once with every chart in widgets. If they only gave a purpose, choose 4 to 8: main values now first (kpi, gauge), then how they moved (line, or bar with bucket_size for totals), then status, losses or oee only if the template has a running rule.',
      'Email report: it emails a dashboard. Use one that fits or make it first, then create_report with that dashboard_id. If no time was given, propose one.',
      'Alert: check the limit with test_alert on past readings, say how often it would have fired, then create_alert. For no data use minutes_without_data, for a long stop minutes_stopped.',
      'Change: read it first (list_dashboards with dashboard_id, get_report, get_alert), then send only what changes. Changing a dashboard also changes the reports that email it.',
      'Delete: a dashboard that a report emails cannot go before that report is deleted or moved to another dashboard. Suggest a pause for a report or alert they may want back.',
      'After saving, say what was made and give the page with dashboard_link. Reports and alerts email only the person asking; others are added on the website.',
    ],
  },
  setup_device: {
    use: 'adding a device, meter or sensor from nothing',
    steps: [
      'find_anything for the location and a template that already fits. Reuse them if they do.',
      'If no template fits: check the catalogue with list_device_metrics (no device_id), create_metric only for what is missing, then create_template.',
      'create_location if needed; devices go only in locations that do not contain others.',
      'If it makes something counted in units (kg, pieces, rolls, metres): create_unit for each, add them with set_template_parameters, set output_metric_key with update_template, and put the numbers on each item with save_list_entry. They count only while a job with that item runs.',
      'create_device. Its key is shown only on the website: give the link with dashboard_link.',
      'Offer, but do not do unasked: a dashboard with its main readings and an alert on the most important one.',
    ],
  },
} as const;

type SkillName = keyof typeof skills;

const names = Object.keys(skills) as [SkillName, ...SkillName[]];

export const getSkill = defineTool({
  name: 'get_skill',
  title: 'Get a guide',
  description: `Steps for a bigger question. Load the matching one first: ${names
    .map((name) => `${name} (${skills[name].use})`)
    .join('; ')}. Not needed for a simple lookup or change.`,
  input: z.object({ name: z.enum(names) }).strict(),
  run: ({ name }) => Promise.resolve({ name, steps: skills[name].steps }),
});

export const tools = [getSkill];
