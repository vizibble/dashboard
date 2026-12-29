import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { SearchField } from '@/shared/components/ui/search-field';
import { Segmented } from '@/shared/components/ui/segmented';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { useOrganisation } from '@/shared/context/organisation-context';
import { colors } from '@/shared/utils/theme';
import { useDevices, useDeviceStatuses, useLocations } from '../shared/hooks';
import { DeviceRow } from './components/device-row';

type Filter = 'all' | 'online' | 'offline';

export function DevicesPage() {
  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState('');

  // In the address, so Home can open the offline ones.
  const { filter = 'all' } = useLocalSearchParams<{ filter?: Filter }>();

  const devicesQuery = useDevices(organisation?.id);

  const statusesQuery = useDeviceStatuses(organisation?.id);

  const locationsQuery = useLocations(organisation?.id);

  const statuses = useMemo(
    () => new Map(statusesQuery.data?.devices.map((item) => [item.id, item]) ?? []),
    [statusesQuery.data],
  );

  const locationNames = useMemo(
    () => new Map(locationsQuery.data?.map((item) => [item.id, item.name]) ?? []),
    [locationsQuery.data],
  );

  const devices = devicesQuery.data ?? [];

  const countOf = (status: Exclude<Filter, 'all'>) =>
    devices.filter((device) => statuses.get(device.id)?.status === status).length;

  const term = search.trim().toLowerCase();

  const filtered = devices.filter(
    (device) =>
      (filter === 'all' || statuses.get(device.id)?.status === filter) &&
      [device.name, device.template_name, locationNames.get(device.location_id)].some((text) =>
        text?.toLowerCase().includes(term),
      ),
  );

  const retry = () => {
    void devicesQuery.refetch();
    void statusesQuery.refetch();
    void locationsQuery.refetch();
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
            <ScreenHeader title="Devices" />
            <SearchField onChangeText={setSearch} placeholder="Search devices" value={search} />
            <Segmented
              onChange={(value) => router.setParams({ filter: value })}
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
        renderItem={({ item }) => (
          <DeviceRow
            device={item}
            location={locationNames.get(item.location_id)}
            status={statuses.get(item.id)}
          />
        )}
      />
    </View>
  );
}
