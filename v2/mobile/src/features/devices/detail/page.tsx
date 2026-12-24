import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/shared/components/ui/card';
import { Icon, type IconName } from '@/shared/components/ui/icon';
import { BackButton } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { connectivity, useDevice, useDeviceStatuses, useLocations } from '../shared/hooks';

export function DeviceDetailPage() {
  const { deviceId } = useLocalSearchParams<{ deviceId: string }>();

  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const deviceQuery = useDevice(organisation?.id, deviceId);

  const statusesQuery = useDeviceStatuses(organisation?.id);

  const locationsQuery = useLocations(organisation?.id);

  const device = deviceQuery.data;

  const status = statusesQuery.data?.devices.find((item) => item.id === deviceId);

  const state = connectivity(status?.status);

  const location = locationsQuery.data?.find((item) => item.id === device?.location_id);

  const retry = () => {
    void deviceQuery.refetch();
    void statusesQuery.refetch();
  };

  return (
    <ScrollView
      className="flex-1 bg-mist dark:bg-slate-950"
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 28,
      }}
      refreshControl={
        <RefreshControl
          onRefresh={retry}
          refreshing={deviceQuery.isRefetching || statusesQuery.isRefetching}
          tintColor={colors.brand}
        />
      }
    >
      <View className="mb-5">
        <BackButton />
      </View>

      {deviceQuery.isPending ? (
        <LoadingState label="Loading device…" />
      ) : deviceQuery.isError ? (
        <EmptyState onRetry={retry} title="Couldn't load device" />
      ) : (
        <View className="gap-4">
          <Card className="items-center gap-3 px-5 py-7">
            <View className="size-16 items-center justify-center rounded-3xl bg-brand-100 dark:bg-slate-800">
              <Icon color={colors.brand} name="devices" size={28} />
            </View>
            <Text className="text-center text-2xl font-bold tracking-tight text-ink dark:text-slate-100">
              {device?.name}
            </Text>
            <StatusPill label={state.label} tone={state.tone} />
          </Card>

          <View className="flex-row gap-3">
            <Tile
              icon={status?.status === 'online' ? 'wifi' : 'wifiOff'}
              label="Connection"
              value={state.label}
            />
            <Tile icon="clock" label="Last seen" value={timeAgo(status?.last_seen_at)} />
          </View>

          <Card className="p-1.5">
            <DetailRow icon="template" label="Template" value={device?.template_name ?? '—'} />
            <View className="mx-4 h-px bg-line dark:bg-slate-800" />
            <DetailRow icon="location" label="Location" value={location?.name ?? '—'} />
            {status?.last_seen_at ? (
              <>
                <View className="mx-4 h-px bg-line dark:bg-slate-800" />
                <DetailRow icon="clock" label="Last reading" value={status.last_seen_at.toLocaleString()} />
              </>
            ) : null}
          </Card>
        </View>
      )}
    </ScrollView>
  );
}

function Tile({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <Card className="flex-1 gap-2 p-4">
      <Icon color={colors.brand} name={icon} size={18} />
      <Text className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</Text>
      <Text className="text-lg font-semibold text-ink dark:text-slate-100" numberOfLines={1}>
        {value}
      </Text>
    </Card>
  );
}

function DetailRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View className="min-h-[54px] flex-row items-center gap-3 px-3.5">
      <Icon color={colors.muted} name={icon} size={16} />
      <Text className="text-sm text-slate-500 dark:text-slate-400">{label}</Text>
      <Text
        className="flex-1 text-right text-sm font-semibold text-ink dark:text-slate-100"
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}
