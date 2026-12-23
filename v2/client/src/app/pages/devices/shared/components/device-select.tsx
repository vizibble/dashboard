import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchDevices } from '@/app/pages/devices/shared/hooks/use-device-queries';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

const NONE = 'none';

type Props = {
  id: string;
  value: string | null;
  onChange: (deviceId: string | null) => void;
  disabled?: boolean;
  /** Offer "No device" (a device whose inputs are all linked one by one). */
  allowNone?: boolean;
};

/** Picks one of the organisation's devices. */
export function DeviceSelect({ id, value, onChange, disabled, allowNone = false }: Props) {
  const { organisation } = useOrganisationContext();

  const { data: devices = [] } = useFetchDevices(organisation.id);

  return (
    <Select
      value={value ?? (allowNone ? NONE : '')}
      disabled={disabled}
      onValueChange={(next) => onChange(next === NONE ? null : next)}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Select a machine" />
      </SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value={NONE}>No machine (linked inputs only)</SelectItem>}
        {devices.map((device) => (
          <SelectItem key={device.id} value={device.id}>
            {device.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
