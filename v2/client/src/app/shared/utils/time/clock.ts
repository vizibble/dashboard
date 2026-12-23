/** "14:05" as "2:05 PM". */
export function to12Hour(value: string) {
  const [hour, minutes] = value.split(':').map(Number);

  if (hour === undefined || minutes === undefined) {
    return value;
  }

  return `${hour % 12 || 12}:${String(minutes).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
