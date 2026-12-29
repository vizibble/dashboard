import type { AlertEvent } from '@vizibble/shared/alerts';
import { formatValue } from '@vizibble/shared/format';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { formatDateTime } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { useAlert, useAlertEvents, useAlertWording } from '../shared/hooks';

/** Events come newest first, so a device is alerting while its first event is a trigger. */
function stillAlerting(events: AlertEvent[]) {
  const seen = new Set<string>();

  return events.filter((event) => {
    const key = event.device_id ?? event.device_name;

    const isNewest = !seen.has(key);

    seen.add(key);

    return isNewest && event.kind === 'triggered';
  });
}

export function AlertDetailPage() {
  const { alertId } = useLocalSearchParams<{ alertId: string }>();

  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const alertQuery = useAlert(organisation?.id, alertId);

  const eventsQuery = useAlertEvents(organisation?.id, alertId);

  const { condition, metricOf } = useAlertWording(organisation?.id);

  const alert = alertQuery.data;

  const events = eventsQuery.data ?? [];

  const isAlerting = Boolean(alert?.enabled && alert.firing_count > 0);

  const alerting = isAlerting ? stillAlerting(events) : [];

  const past = events.filter((event) => !alerting.includes(event));

  const retry = () => {
    void alertQuery.refetch();
    void eventsQuery.refetch();
  };

  const valueOf = (event: AlertEvent) =>
    event.text ??
    (event.value === null
      ? undefined
      : formatValue(event.value, (alert && metricOf(alert)) ?? null, {
          decimals: null,
          show_unit: true,
          true_label: null,
          false_label: null,
          aggregation: null,
        }));

  const content = () => {
    if (alertQuery.isError || eventsQuery.isError) {
      return <EmptyState onRetry={retry} title="Couldn't load alert" />;
    }
    if (!alert || eventsQuery.isPending) {
      return <LoadingState label="Loading alert…" />;
    }

    return (
      <View className="gap-6">
        {alerting.length > 0 ? (
          <View className="gap-3">
            <Text className="text-xl font-bold text-ink">Alerting now</Text>
            <Card className="border border-rose-200 !bg-rose-50 p-1.5">
              {alerting.map((event) => (
                <EventRow
                  key={event.id}
                  detail={`Since ${formatDateTime(event.occurred_at)}`}
                  event={event}
                  value={valueOf(event)}
                />
              ))}
            </Card>
          </View>
        ) : (
          <StatusPill
            label={!alert.enabled ? 'Paused' : isAlerting ? 'Alerting' : 'All clear'}
            tone={!alert.enabled ? 'gray' : isAlerting ? 'red' : 'green'}
          />
        )}
        <View className="gap-3">
          <Text className="text-xl font-bold text-ink">History</Text>
          {past.length === 0 ? (
            <EmptyState
              icon="alerts"
              title={alerting.length > 0 ? 'No earlier alerts' : 'No alerts so far'}
            />
          ) : (
            <Card className="p-1.5">
              {past.map((event) => (
                <EventRow
                  key={event.id}
                  detail={`${event.kind === 'triggered' ? 'Alert' : 'Back to normal'}, ${formatDateTime(event.occurred_at)}`}
                  event={event}
                  value={valueOf(event)}
                />
              ))}
            </Card>
          )}
        </View>
      </View>
    );
  };

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 28,
      }}
      refreshControl={
        <RefreshControl
          onRefresh={retry}
          refreshing={alertQuery.isRefetching || eventsQuery.isRefetching}
          tintColor={colors.brand}
        />
      }
    >
      <ScreenHeader back subtitle={alert ? condition(alert) : undefined} title={alert?.name ?? 'Alert'} />
      {content()}
    </ScrollView>
  );
}

/** One device's alert; opens the device. */
function EventRow({ event, detail, value }: { event: AlertEvent; detail: string; value?: string }) {
  const { device_id: deviceId } = event;

  return (
    <Pressable
      accessibilityRole={deviceId ? 'button' : undefined}
      className="min-h-[56px] flex-row items-center gap-3 rounded-xl px-3.5 py-2 active:opacity-70"
      disabled={!deviceId}
      onPress={() => deviceId && router.push(`/device/${encodeURIComponent(deviceId)}` as Href)}
    >
      <View
        className={`size-2.5 rounded-full ${event.kind === 'triggered' ? 'bg-rose-500' : 'bg-emerald-500'}`}
      />
      <View className="flex-1 gap-0.5">
        <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
          {event.device_name}
        </Text>
        <Text className="text-xs text-slate-500">{detail}</Text>
      </View>
      {value ? <Text className="max-w-[40%] text-right text-base text-ink">{value}</Text> : null}
      {deviceId ? <Icon color={colors.placeholder} name="chevronRight" size={14} /> : null}
    </Pressable>
  );
}
