/**
 * Returns the reporting window: Previous 08:30 IST -> Current 08:30 IST
 * The returned Date objects represent UTC timestamps.
 */
export function getISTBoundaryTimestamps(): {
  startTime: Date;
  endTime: Date;
} {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const BOUNDARY_MS = 8.5 * 60 * 60 * 1000;
  // Days since epoch, counted from 08:30 IST
  const today = Math.floor((Date.now() + IST_OFFSET_MS - BOUNDARY_MS) / DAY_MS);
  const endTime = new Date(today * DAY_MS + BOUNDARY_MS - IST_OFFSET_MS);
  return { startTime: new Date(endTime.getTime() - DAY_MS), endTime };
}
