import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AlertOperator } from '@vizibble/shared/alerts';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { OrganisationPill, ScreenHeader } from '@/shared/components/ui/screen-header';
import { Segmented } from '@/shared/components/ui/segmented';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { useNotificationPermission } from '@/shared/hooks/use-notifications';
import { useToast } from '@/shared/hooks/use-toast';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { setAlertEnabled } from '../shared/api';
import { useAlerts } from '../shared/hooks';

type Filter = 'all' | 'firing' | 'off';

const OPERATORS: Record<AlertOperator, string> = {
  above: '>',
  at_or_above: '≥',
  below: '<',
  at_or_below: '≤',
  changed: 'changes',
};

export function AlertsPage() {
  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const toast = useToast();

  const notificationPermission = useNotificationPermission();

  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<Filter>('all');

  const alertsQuery = useAlerts(organisation?.id);

  const enabledMutation = useMutation({
    mutationFn: ({ alertId, enabled }: { alertId: string; enabled: boolean }) =>
      setAlertEnabled(organisation!.id, alertId, enabled),
    onSuccess: (_, { enabled }) => {
      toast.success(enabled ? 'Alert turned on' : 'Alert turned off');
      void queryClient.invalidateQueries({ queryKey: ['alerts', organisation?.id] });
    },
    onError: (error) => toast.error("Couldn't update alert", error.message),
  });

  const alerts = alertsQuery.data ?? [];

  const isFiring = (alert: (typeof alerts)[number]) => alert.enabled && alert.firing_count > 0;

  const firingCount = alerts.filter(isFiring).length;

  const offCount = alerts.filter((alert) => !alert.enabled).length;

  // Firing alerts first, then by name.
  const visible = alerts
    .filter((alert) => (filter === 'firing' ? isFiring(alert) : filter === 'off' ? !alert.enabled : true))
    .sort((a, b) => Number(isFiring(b)) - Number(isFiring(a)) || a.name.localeCompare(b.name));

  const enableNotifications = async () => {
    const token = await notificationPermission.request();

    if (token) {
      toast.success('Notifications on');
    } else {
      toast.warning('Notifications are off', 'Turn them on in your phone settings.');
    }
  };

  return (
    <View className="flex-1 bg-mist dark:bg-slate-950">
      <FlatList
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingTop: insets.top + 16,
          paddingBottom: 28,
        }}
        data={visible}
        ItemSeparatorComponent={() => <View className="h-2.5" />}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            onRefresh={() => void alertsQuery.refetch()}
            refreshing={alertsQuery.isRefetching}
            tintColor={colors.brand}
          />
        }
        ListHeaderComponent={
          <View className="mb-4 gap-4">
            <ScreenHeader
              eyebrow={organisation ? <OrganisationPill name={organisation.name} /> : undefined}
              title="Alerts"
            />
            {notificationPermission.status !== 'granted' && notificationPermission.status !== 'unknown' ? (
              <Pressable
                accessibilityRole="button"
                className="active:opacity-90"
                onPress={() => void enableNotifications()}
              >
                <View className="flex-row items-center gap-3 rounded-3xl bg-ink p-4 dark:bg-slate-900">
                  <View className="size-10 items-center justify-center rounded-2xl bg-white/10">
                    <Icon color={colors.brand} name="bellBadge" size={19} />
                  </View>
                  <Text className="flex-1 text-base font-semibold text-white">Turn on notifications</Text>
                  <Icon color="#ffffff" name="chevronRight" size={14} />
                </View>
              </Pressable>
            ) : null}
            <Segmented
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: alerts.length },
                { value: 'firing', label: 'Firing', count: firingCount },
                { value: 'off', label: 'Off', count: offCount },
              ]}
              value={filter}
            />
          </View>
        }
        ListEmptyComponent={
          alertsQuery.isPending ? (
            <LoadingState label="Loading alerts…" />
          ) : alertsQuery.isError ? (
            <EmptyState
              description="Check your connection and try again."
              onRetry={() => void alertsQuery.refetch()}
              title="Couldn't load alerts"
            />
          ) : (
            <EmptyState
              icon="alerts"
              title={
                filter === 'firing'
                  ? 'All clear'
                  : filter === 'off'
                    ? 'No alerts turned off'
                    : 'No alerts yet'
              }
              description={filter === 'all' ? 'Create alerts on the web to see them here.' : undefined}
            />
          )
        }
        renderItem={({ item }) => {
          const firing = isFiring(item);

          return (
            <Card className={`gap-3 p-4 ${firing ? 'border border-rose-200 dark:border-rose-900' : ''}`}>
              <View className="flex-row items-center gap-3.5">
                <View
                  className="size-11 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950"
                >
                  <Icon color={colors.warning} name="warning" size={19} />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-base font-bold text-ink dark:text-slate-100" numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text className="text-sm text-slate-500 dark:text-slate-400" numberOfLines={1}>
                    {item.metric_key} {OPERATORS[item.operator]} {item.threshold?.toLocaleString()}
                  </Text>
                </View>
                {item.can_edit ? (
                  <Switch
                    accessibilityLabel={`${item.name} ${item.enabled ? 'on' : 'off'}`}
                    disabled={enabledMutation.isPending}
                    onValueChange={(enabled) => enabledMutation.mutate({ alertId: item.id, enabled })}
                    thumbColor="#ffffff"
                    trackColor={{ false: '#cbd5e1', true: colors.brand }}
                    value={item.enabled}
                  />
                ) : null}
              </View>
              <View className="flex-row items-center justify-between gap-3">
                <StatusPill
                  label={
                    !item.enabled
                      ? 'Off'
                      : firing
                        ? `Firing on ${item.firing_count} device${item.firing_count === 1 ? '' : 's'}`
                        : 'Monitoring'
                  }
                  tone={!item.enabled ? 'gray' : firing ? 'red' : 'green'}
                />
                <Text className="text-xs text-slate-400">
                  {item.last_triggered_at
                    ? `Triggered ${timeAgo(item.last_triggered_at).toLowerCase()}`
                    : 'Never triggered'}
                </Text>
              </View>
            </Card>
          );
        }}
      />
    </View>
  );
}
