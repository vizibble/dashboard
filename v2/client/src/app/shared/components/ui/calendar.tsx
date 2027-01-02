import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';

/** A month to pick one day from. */
export function Calendar({ selected, onSelect }: { selected: Date; onSelect: (day: Date) => void }) {
  return (
    <DayPicker
      mode="single"
      required
      showOutsideDays
      weekStartsOn={1}
      selected={selected}
      defaultMonth={selected}
      onSelect={onSelect}
      className="[--rdp-accent-color:var(--primary)]! [--rdp-day-height:2.25rem]! [--rdp-day-width:2.25rem]! [--rdp-day_button-height:2.25rem]! [--rdp-day_button-width:2.25rem]! [--rdp-today-color:var(--accent-foreground)]!"
    />
  );
}
