import { alertCondition, type AlertSummary } from '@vizibble/shared/alerts';
import type { DeviceStatus } from '@vizibble/shared/analytics';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/ui/card';
import { Icon, type IconName } from '@/shared/components/ui/icon';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';

/** More than this and the list points to the full screen instead. */
const LIMIT = 4;

type Item = { key: string; icon: IconName; color: string; title: string; detail: string; href: string };

/** Firing alerts and offline devices: the reason to open the app. */
export function NeedsAttention({
  alerts,
  statuses,
}: {
  alerts: AlertSummary[] | undefined;
  statuses: DeviceStatus[];
}) {
  // Nothing is claimed until both are known.
  if (!alerts) {
    return null;
  }

  const items: Item[] = [
    ...alerts
      .filter((alert) => alert.enabled && alert.firing_count > 0)
      .map((alert) => ({
        key: alert.id,
        icon: 'warning' as const,
        color: colors.warning,
        title: alert.name,
        detail: alertCondition(alert),
        href: `/alert/${encodeURIComponent(alert.id)}`,
      })),
    ...statuses
      .filter((device) => device.status === 'offline')
      .map((device) => ({
        key: device.id,
        icon: 'wifiOff' as const,
        color: colors.critical,
        title: device.name,
        detail: `Offline. Last seen ${timeAgo(device.last_seen_at).toLowerCase()}`,
        href: `/device/${encodeURIComponent(device.id)}`,
      })),
  ];

  if (items.length === 0) {
    return null;
  }

  return (
    <Card className="p-1.5">
      <Text className="px-3.5 pb-1 pt-3 text-base font-bold text-ink">Needs attention ({items.length})</Text>
      {items.slice(0, LIMIT).map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          className="min-h-[56px] flex-row items-center gap-3 rounded-xl px-3.5 py-2 active:bg-mist"
          onPress={() => router.push(item.href as Href)}
        >
          <Icon color={item.color} name={item.icon} size={18} />
          <View className="flex-1">
            <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
              {item.title}
            </Text>
            <Text className="text-xs text-slate-500" numberOfLines={1}>
              {item.detail}
            </Text>
          </View>
          <Icon color={colors.placeholder} name="chevronRight" size={14} />
        </Pressable>
      ))}
      {items.length > LIMIT ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-[44px] justify-center px-3.5"
          onPress={() => router.push('/alerts')}
        >
          <Text className="text-sm font-semibold text-brand-700">See all alerts</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}
