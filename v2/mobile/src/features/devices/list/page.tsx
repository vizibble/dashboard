import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { connectivity } from '@vizibble/shared/format';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { OrganisationPill, ScreenHeader } from '@/shared/components/ui/screen-header';
import { SearchField } from '@/shared/components/ui/search-field';
import { Segmented } from '@/shared/components/ui/segmented';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { useDevices, useDeviceStatuses } from '../shared/hooks';

type Filter = 'all' | 'online' | 'offline';

export function DevicesPage() {
  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState('');

  const [filter, setFilter] = useState<Filter>('all');

  const devicesQuery = useDevices(organisation?.id);

  const statusesQuery = useDeviceStatuses(organisation?.id);

  const statuses = useMemo(
    () => new Map(statusesQuery.data?.devices.map((item) => [item.id, item]) ?? []),
    [statusesQuery.data],
  );

  const devices = devicesQuery.data ?? [];

  const countOf = (status: Exclude<Filter, 'all'>) =>
    devices.filter((device) => statuses.get(device.id)?.status === status).length;

  const term = search.trim().toLowerCase();

  const filtered = devices.filter(
    (device) =>
      (filter === 'all' || statuses.get(device.id)?.status === filter) &&
      (device.name.toLowerCase().includes(term) || device.template_name.toLowerCase().includes(term)),
  );

  const retry = () => {
    void devicesQuery.refetch();
    void statusesQuery.refetch();
  };

  return (
    <View className="flex-1 bg-mist">
      <FlatList
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingTop: insets.top + 16,
          paddingBottom: 28,
        }}
        data={filtered}
        ItemSeparatorComponent={() => <View className="h-2.5" />}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            onRefresh={retry}
            refreshing={devicesQuery.isRefetching || statusesQuery.isRefetching}
            tintColor={colors.brand}
          />
        }
        ListHeaderComponent={
          <View className="mb-4 gap-4">
            <ScreenHeader
              eyebrow={organisation ? <OrganisationPill name={organisation.name} /> : undefined}
              title="Devices"
            />
            <SearchField onChangeText={setSearch} placeholder="Search devices" value={search} />
            <Segmented
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: devices.length },
                { value: 'online', label: 'Online', count: countOf('online') },
                { value: 'offline', label: 'Offline', count: countOf('offline') },
              ]}
              value={filter}
            />
          </View>
        }
        ListEmptyComponent={
          devicesQuery.isPending ? (
            <LoadingState label="Loading devices…" />
          ) : devicesQuery.isError ? (
            <EmptyState
              description="Check your connection and try again."
              onRetry={retry}
              title="Couldn't load devices"
            />
          ) : (
            <EmptyState
              icon="devices"
              title={search || filter !== 'all' ? 'No matching devices' : 'No devices yet'}
            />
          )
        }
        renderItem={({ item }) => {
          const status = statuses.get(item.id);

          const state = connectivity(status?.status);

          return (
            <Pressable
              accessibilityLabel={`${item.name}, ${state.label}`}
              accessibilityRole="button"
              className="active:opacity-80"
              onPress={() => router.push(`/device/${encodeURIComponent(item.id)}` as Href)}
            >
              <Card className="flex-row items-center gap-3.5 p-4">
                <View className="size-11 items-center justify-center rounded-2xl bg-brand-100">
                  <Icon color={colors.brand} name="devices" size={19} />
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-base font-bold text-ink" numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text className="text-sm text-slate-500" numberOfLines={1}>
                    {item.template_name}
                    {status?.last_seen_at ? ` · ${timeAgo(status.last_seen_at)}` : ''}
                  </Text>
                </View>
                <StatusPill label={state.label} tone={state.tone} />
              </Card>
            </Pressable>
          );
        }}
      />
    </View>
  );
}
