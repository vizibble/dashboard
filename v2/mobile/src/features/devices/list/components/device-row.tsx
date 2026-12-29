import type { DeviceStatus } from '@vizibble/shared/analytics';
import type { Device } from '@vizibble/shared/devices';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { deviceNow, useActivityToday } from '@/features/activity/hooks';
import { Card } from '@/shared/components/ui/card';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';

/** A device, where it stands and what it is doing now. */
export function DeviceRow({
  device,
  status,
  location,
}: {
  device: Device;
  status: DeviceStatus | undefined;
  location: string | undefined;
}) {
  const { organisation } = useOrganisation();

  const isOnline = status?.status === 'online';

  // Rows on screen only; a device that sends nothing has no running state to ask for.
  const activityQuery = useActivityToday(organisation?.id, isOnline ? device.id : undefined);

  const now = deviceNow(status?.status, activityQuery.data);

  const detail = now.since
    ? `for ${now.since}`
    : !isOnline && status?.last_seen_at
      ? timeAgo(status.last_seen_at)
      : undefined;

  return (
    <Pressable
      accessibilityLabel={[device.name, now.label, detail].filter(Boolean).join(', ')}
      accessibilityRole="button"
      className="active:opacity-80"
      onPress={() => router.push(`/device/${encodeURIComponent(device.id)}` as Href)}
    >
      <Card className="flex-row items-center gap-3 p-4">
        <View className="flex-1 gap-0.5">
          <Text className="text-base font-bold text-ink" numberOfLines={1}>
            {device.name}
          </Text>
          <Text className="text-sm text-slate-500" numberOfLines={1}>
            {location ?? device.template_name}
          </Text>
        </View>
        <View className="items-end gap-1">
          <StatusPill label={now.label} tone={now.tone} />
          {detail ? <Text className="text-xs text-slate-500">{detail}</Text> : null}
        </View>
      </Card>
    </Pressable>
  );
}
