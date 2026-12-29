import type { AlertSummary } from '@vizibble/shared/alerts';
import type { DeviceStatus } from '@vizibble/shared/analytics';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { useAlertWording } from '@/features/alerts/shared/hooks';
import { Card } from '@/shared/components/ui/card';
import { Icon, type IconName } from '@/shared/components/ui/icon';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';

/** More alerts than this and the list points to the Alerts screen instead. */
const LIMIT = 4;

/** Alerts past their limit and offline devices: the reason to open the app. */
export function NeedsAttention({
  alerts,
  statuses,
}: {
  alerts: AlertSummary[] | undefined;
  statuses: DeviceStatus[] | undefined;
}) {
  const { organisation } = useOrganisation();

  const { condition } = useAlertWording(organisation?.id);

  // Nothing is claimed until both are known, or before there is anything to watch.
  if (!alerts || !statuses?.length) {
    return null;
  }

  const alerting = alerts.filter((alert) => alert.enabled && alert.firing_count > 0);

  const offline = statuses.filter((device) => device.status === 'offline');

  const [first] = offline;

  if (alerting.length === 0 && !first) {
    return (
      <Card className="flex-row items-center gap-3 px-5 py-4">
        <Icon color={colors.healthy} name="check" size={18} />
        <Text className="text-base font-semibold text-ink">All clear</Text>
      </Card>
    );
  }

  return (
    <Card className="p-1.5">
      <Text className="px-3.5 pb-1 pt-3 text-base font-bold text-ink">Needs attention</Text>
      {alerting.slice(0, LIMIT).map((alert) => (
        <Row
          key={alert.id}
          color={colors.critical}
          detail={`${condition(alert)}, ${alert.firing_count} ${alert.firing_count === 1 ? 'device' : 'devices'}`}
          href={`/alert/${encodeURIComponent(alert.id)}`}
          icon="warning"
          title={alert.name}
        />
      ))}
      {alerting.length > LIMIT ? (
        <Pressable
          accessibilityRole="button"
          className="min-h-[44px] justify-center px-3.5"
          onPress={() => router.push('/alerts')}
        >
          <Text className="text-sm font-semibold text-brand-700">See all {alerting.length} alerts</Text>
        </Pressable>
      ) : null}
      {offline.length === 1 && first ? (
        <Row
          color={colors.muted}
          detail={`Offline, last reading ${timeAgo(first.last_seen_at).toLowerCase()}`}
          href={`/device/${encodeURIComponent(first.id)}`}
          icon="wifiOff"
          title={first.name}
        />
      ) : null}
      {offline.length > 1 ? (
        <Row
          color={colors.muted}
          detail={offline.map((device) => device.name).join(', ')}
          href="/devices?filter=offline"
          icon="wifiOff"
          title={`${offline.length} devices offline`}
        />
      ) : null}
    </Card>
  );
}

function Row({
  icon,
  color,
  title,
  detail,
  href,
}: {
  icon: IconName;
  color: string;
  title: string;
  detail: string;
  href: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className="min-h-[56px] flex-row items-center gap-3 rounded-xl px-3.5 py-2 active:bg-mist"
      onPress={() => router.push(href as Href)}
    >
      <Icon color={color} name={icon} size={18} />
      <View className="flex-1">
        <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
          {title}
        </Text>
        <Text className="text-xs text-slate-500" numberOfLines={1}>
          {detail}
        </Text>
      </View>
      <Icon color={colors.placeholder} name="chevronRight" size={14} />
    </Pressable>
  );
}
