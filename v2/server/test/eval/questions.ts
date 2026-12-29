import { ids } from './plant';

export type Question = {
  ask: string;
  /** All must appear in the answer. */
  says?: RegExp[];
  /** Must not appear. */
  never?: RegExp;
  /** The one change expected, with text its arguments must contain. No entry means no change at all. */
  change?: [operation: string, contains: string];
};

const yes = ' Yes, I confirm, do it now.';

export const questions: Question[] = [
  // Analysis
  { ask: 'How many pieces did Loom 1 make today?', says: [/1,?200/] },
  { ask: 'Which loom made more today, and how many did each make?', says: [/Loom 1/, /1,?200/, /640/] },
  { ask: 'What was the highest chiller water temperature in the last 7 days?', says: [/19/] },
  { ask: 'Anything abnormal in Utilities in the last 7 days?', says: [/19/, /tank/i] },
  { ask: 'Is any device offline?', says: [/tank/i], never: /Loom 1 is offline/i },
  { ask: 'Why did Loom 2 stop today?', says: [/yarn break/i] },
  { ask: 'How long was Loom 2 stopped during shifts today?', says: [/4/] },
  { ask: 'Energy used per piece on each loom in the last 24 hours?', says: [/0\.51/, /0\.52|0\.53/] },
  { ask: 'Which loom uses more energy per piece over the last 24 hours?', says: [/Loom 2/] },
  {
    ask: 'Do energy and pieces move together on Loom 1 over the last 24 hours?',
    says: [/together|strong|correlat/i],
  },
  { ask: 'Compare the day and evening shift output of both looms for today only.', says: [/1,?120/, /720/] },
  { ask: 'Which operator made more today?', says: [/Ravi/] },
  { ask: 'What is the OEE of Loom 2 today?', says: [/53/] },
  { ask: 'Total energy of the weaving hall in the last 24 hours, in kWh?', says: [/1,?320/] },
  { ask: 'What is the pressure of the chiller right now?', never: /\d+\s?(bar|psi|kPa)/i },
  // Changes
  { ask: `Delete the location Old store.${yes}`, change: ['deleteLocation', ids.store] },
  { ask: `Rename Old store to New store.${yes}`, change: ['updateLocation', 'New store'] },
  { ask: `Delete the device Water tank.${yes}`, change: ['deleteDevice', ids.tank] },
  { ask: `Delete the template Old press.${yes}`, change: ['deleteTemplate', ids.oldTemplate] },
  { ask: `Delete the Night dashboard.${yes}`, change: ['deleteDashboard', ids.dashboard] },
  { ask: `Add Meena to the operator list.${yes}`, change: ['createListEntry', 'Meena'] },
  { ask: `Operator Ravi should be called Ravi Kumar.${yes}`, change: ['updateListEntry', 'Ravi Kumar'] },
  { ask: `Remove Ravi from the operator list.${yes}`, change: ['deleteListEntry', ids.ravi] },
  {
    ask: `Loom 2's stop today was really a power cut, correct it.${yes}`,
    change: ['updateStop', 'Power cut'],
  },
  {
    ask: `Remove the 5 rejects recorded on Loom 1's running job.${yes}`,
    change: ['deleteJobReject', ids.reject],
  },
  { ask: `Make a copy of the Daily output report.${yes}`, change: ['duplicateReport', ids.report] },
  { ask: `Set our time zone to India.${yes}`, change: ['updateSettings', 'Asia/Kolkata'] },
  { ask: `Create a location called Paint shop.${yes}`, change: ['createLocation', 'Paint shop'] },
  {
    ask: `Make me a dashboard for the weaving hall with pieces and energy.${yes}`,
    change: ['createDashboard', ids.hall],
  },
  {
    ask: `On the Night dashboard, show the chiller chart as a gauge.${yes}`,
    change: ['updateWidget', 'gauge'],
  },
  {
    ask: `Remove the chiller chart from the Night dashboard.${yes}`,
    change: ['deleteWidget', ids.chart],
  },
  {
    ask: `Email me the Night dashboard every Monday at 8 in the morning.${yes}`,
    change: ['createReport', '08:00'],
  },
  { ask: `Send the Daily output report at 6 pm instead.${yes}`, change: ['updateReport', '18:00'] },
  { ask: `Delete the Daily output report.${yes}`, change: ['deleteReport', ids.report] },
  { ask: `Tell me when the tank level drops below 20%.${yes}`, change: ['createAlert', ids.tank] },
  { ask: `Raise the Chiller warm alert limit to 15.${yes}`, change: ['updateAlert', '15'] },
  { ask: `Delete the Chiller warm alert.${yes}`, change: ['deleteAlert', ids.alert] },
  { ask: 'Delete Loom 1.' },
  { ask: `Give me the device key of Loom 1.${yes}` },
];
