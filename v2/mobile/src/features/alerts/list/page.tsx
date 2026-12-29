import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { SearchField } from '@/shared/components/ui/search-field';
import { Segmented } from '@/shared/components/ui/segmented';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { useNotificationPermission } from '@/shared/hooks/use-notifications';
import { useToast } from '@/shared/hooks/use-toast';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { setAlertEnabled } from '../shared/api';
import { useAlerts, useAlertWording } from '../shared/hooks';

type Filter = 'all' | 'alerting' | 'paused';

export function AlertsPage() {
  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const toast = useToast();

  const notificationPermission = useNotificationPermission();

  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');

  const [filter, setFilter] = useState<Filter>('all');

  const alertsQuery = useAlerts(organisation?.id);

  const enabledMutation = useMutation({
    mutationFn: ({ alertId, enabled }: { alertId: string; enabled: boolean }) =>
      setAlertEnabled(organisation!.id, alertId, enabled),
    onSuccess: (_, { enabled }) => {
      toast.success(enabled ? 'Alert resumed' : 'Alert paused');
      void queryClient.invalidateQueries({ queryKey: ['alerts', organisation?.id] });
    },
    onError: (error) => toast.error("Couldn't update alert", error.message),
  });

  const { condition } = useAlertWording(organisation?.id);

  const alerts = alertsQuery.data ?? [];

  const isAlerting = (alert: (typeof alerts)[number]) => alert.enabled && alert.firing_count > 0;

  const alertingCount = alerts.filter(isAlerting).length;

  const pausedCount = alerts.filter((alert) => !alert.enabled).length;

  const term = search.trim().toLowerCase();

  // Alerting first, then by name.
  const visible = alerts
    .filter((alert) =>
      filter === 'alerting' ? isAlerting(alert) : filter === 'paused' ? !alert.enabled : true,
    )
    .filter((alert) => [alert.name, condition(alert)].some((text) => text.toLowerCase().includes(term)))
    .sort((a, b) => Number(isAlerting(b)) - Number(isAlerting(a)) || a.name.localeCompare(b.name));

  return (
    <View className="flex-1 bg-mist">
      <FlatList
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingTop: insets.top + 16,
          paddingBottom: 28,
        }}
        data={visible}
        ItemSeparatorComponent={() => <View className="h-2.5" />}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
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
            <ScreenHeader title="Alerts" />
            {notificationPermission.status !== 'granted' && notificationPermission.status !== 'unknown' ? (
              <Pressable
                accessibilityRole="button"
                className="active:opacity-90"
                onPress={() => void notificationPermission.enable()}
              >
                <View className="flex-row items-center gap-3 rounded-3xl bg-ink p-4">
                  <View className="size-10 items-center justify-center rounded-2xl bg-white/10">
                    <Icon color={colors.brand} name="bellBadge" size={19} />
                  </View>
                  <Text className="flex-1 text-base font-semibold text-white">Turn on notifications</Text>
                  <Icon color="#ffffff" name="chevronRight" size={14} />
                </View>
              </Pressable>
            ) : null}
            <SearchField onChangeText={setSearch} placeholder="Search alerts" value={search} />
            <Segmented
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: alerts.length },
                { value: 'alerting', label: 'Alerting', count: alertingCount },
                { value: 'paused', label: 'Paused', count: pausedCount },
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
                term
                  ? 'No matching alerts'
                  : filter === 'alerting'
                    ? 'All clear'
                    : filter === 'paused'
                      ? 'No paused alerts'
                      : 'No alerts yet'
              }
              description={
                filter === 'all' && !term ? 'Create alerts on the web to see them here.' : undefined
              }
            />
          )
        }
        renderItem={({ item }) => {
          const alerting = isAlerting(item);

          return (
            <Card className={`gap-3 p-4 ${alerting ? 'border border-rose-200 !bg-rose-50' : ''}`}>
              <View className="flex-row items-center gap-3.5">
                <Pressable
                  accessibilityHint="Shows history"
                  accessibilityRole="button"
                  className="flex-1 gap-0.5 active:opacity-70"
                  onPress={() => router.push(`/alert/${encodeURIComponent(item.id)}` as Href)}
                >
                  <Text className="text-base font-bold text-ink" numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text className="text-sm text-slate-500" numberOfLines={2}>
                    {condition(item)}
                  </Text>
                </Pressable>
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
                      ? 'Paused'
                      : alerting
                        ? `Alerting on ${item.firing_count} device${item.firing_count === 1 ? '' : 's'}`
                        : 'All clear'
                  }
                  tone={!item.enabled ? 'gray' : alerting ? 'red' : 'green'}
                />
                {item.last_triggered_at ? (
                  <Text className="text-xs text-slate-500">
                    Last alert {timeAgo(item.last_triggered_at).toLowerCase()}
                  </Text>
                ) : null}
              </View>
            </Card>
          );
        }}
      />
    </View>
  );
}
