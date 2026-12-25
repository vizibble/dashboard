import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DeviceInput } from '@vizibble/shared/devices';
import { connectivity, formatValue } from '@vizibble/shared/format';

import { Card } from '@/shared/components/ui/card';
import { Icon, type IconName } from '@/shared/components/ui/icon';
import { BackButton } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { useDevice, useDeviceStatuses, useLocations } from '../shared/hooks';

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
      className="flex-1 bg-mist"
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
            <View className="size-16 items-center justify-center rounded-3xl bg-brand-100">
              <Icon color={colors.brand} name="devices" size={28} />
            </View>
            <Text className="text-center text-2xl font-bold tracking-tight text-ink">{device?.name}</Text>
            <View>
              <StatusPill label={state.label} tone={state.tone} />
            </View>
            {status?.last_seen_at ? (
              <Text className="text-xs text-slate-500">
                Last seen {timeAgo(status.last_seen_at).toLowerCase()}
              </Text>
            ) : null}
          </Card>

          {device?.inputs.length ? (
            <Card className="p-1.5">
              <Text className="px-3.5 pt-3 text-base font-bold text-ink">Latest readings</Text>
              {device.inputs.map((input) => (
                <View key={input.name} className="min-h-[54px] flex-row items-center gap-3 px-3.5 py-2">
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
                      {input.name}
                    </Text>
                    <Text className={`text-xs ${input.problem ? 'text-rose-700' : 'text-slate-500'}`}>
                      {input.problem ?? timeAgo(input.at)}
                    </Text>
                  </View>
                  <Text className="text-2xl font-light text-ink">{reading(input)}</Text>
                </View>
              ))}
            </Card>
          ) : null}

          <Card className="p-1.5">
            <DetailRow icon="template" label="Template" value={device?.template_name ?? '—'} />
            <View className="mx-4 h-px bg-line" />
            <DetailRow icon="location" label="Location" value={location?.name ?? '—'} />
          </Card>
        </View>
      )}
    </ScrollView>
  );
}

function reading(input: DeviceInput) {
  const value = input.value_numeric ?? input.value_boolean ?? input.value_text;

  return formatValue(value, null, {
    decimals: null,
    show_unit: false,
    true_label: null,
    false_label: null,
    aggregation: null,
  });
}

function DetailRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View className="min-h-[54px] flex-row items-center gap-3 px-3.5">
      <Icon color={colors.muted} name={icon} size={16} />
      <Text className="text-sm text-slate-500">{label}</Text>
      <Text className="flex-1 text-right text-sm font-semibold text-ink" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}
