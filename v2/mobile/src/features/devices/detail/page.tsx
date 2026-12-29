import { useQueryClient } from '@tanstack/react-query';
import type { Activity } from '@vizibble/shared/activity';
import type { DeviceContext } from '@vizibble/shared/context';
import { formatPercent, formatQty } from '@vizibble/shared/format';
import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityTimeline } from '@/features/activity/components/activity-timeline';
import { deviceNow, useActivityToday } from '@/features/activity/hooks';
import { DashboardCard } from '@/features/dashboards/shared/components/dashboard-card';
import { useDashboards } from '@/features/dashboards/shared/hooks/use-dashboard-queries';
import { Card } from '@/shared/components/ui/card';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { useDevice, useDeviceContext, useDeviceStatuses, useLocations } from '../shared/hooks';
import { ReadingsCard } from './components/readings-card';

export function DeviceDetailPage() {
  const { deviceId } = useLocalSearchParams<{ deviceId: string }>();

  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const queryClient = useQueryClient();

  const deviceQuery = useDevice(organisation?.id, deviceId);

  const statusesQuery = useDeviceStatuses(organisation?.id);

  const locationsQuery = useLocations(organisation?.id);

  const contextQuery = useDeviceContext(organisation?.id, deviceId);

  const activityQuery = useActivityToday(organisation?.id, deviceId);

  const dashboardsQuery = useDashboards(organisation?.id, deviceId);

  const device = deviceQuery.data;

  const status = statusesQuery.data?.devices.find((item) => item.id === deviceId);

  const activity = activityQuery.data;

  const now = deviceNow(status?.status, activity);

  const location = locationsQuery.data?.find((item) => item.id === device?.location_id);

  // Everything on this screen, including the readings and an open chart.
  const refresh = () => void queryClient.refetchQueries({ type: 'active' });

  const jobDetails = contextQuery.data?.current.filter((key) => key.value !== null) ?? [];

  if (!device) {
    return (
      <View className="flex-1 bg-mist px-5" style={{ paddingTop: insets.top + 12 }}>
        <ScreenHeader back title="Device" />
        {deviceQuery.isError ? (
          <EmptyState onRetry={() => void deviceQuery.refetch()} title="Couldn't load device" />
        ) : (
          <LoadingState label="Loading device…" />
        )}
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 28,
      }}
      refreshControl={
        <RefreshControl onRefresh={refresh} refreshing={deviceQuery.isRefetching} tintColor={colors.brand} />
      }
    >
      <ScreenHeader
        back
        subtitle={location ? `${device.template_name} in ${location.name}` : device.template_name}
        title={device.name}
      />

      <View className="gap-4">
        {statusesQuery.data ? (
          <View className="flex-row items-center gap-2">
            <StatusPill label={now.label} tone={now.tone} />
            {now.since ? (
              <Text className="text-sm text-slate-500">for {now.since}</Text>
            ) : status?.status === 'offline' ? (
              <Text className="text-sm text-slate-500">
                Last reading {timeAgo(status.last_seen_at).toLowerCase()}
              </Text>
            ) : null}
          </View>
        ) : null}

        {activity?.has_rule && activity.periods.length > 0 ? <TodayCard activity={activity} /> : null}
        {jobDetails.length > 0 ? <JobCard details={jobDetails} /> : null}
        <ReadingsCard deviceId={device.id} />

        {dashboardsQuery.data?.length ? (
          <View className="gap-3">
            <Text className="text-xl font-bold text-ink">Dashboards</Text>
            {dashboardsQuery.data.map((dashboard) => (
              <DashboardCard key={dashboard.id} dashboard={dashboard} />
            ))}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function TodayCard({ activity }: { activity: Activity }) {
  const figures = [
    { label: 'Made', value: activity.made, text: formatQty(activity.made && Math.floor(activity.made)) },
    { label: 'Rejected', value: activity.rejected, text: formatQty(activity.rejected) },
    { label: 'OEE', value: activity.oee.oee, text: formatPercent(activity.oee.oee) },
  ].filter((figure) => figure.value !== null);

  return (
    <Card className="gap-4 p-5">
      <Text className="text-base font-bold text-ink">Today</Text>
      <ActivityTimeline activity={activity} />
      {figures.length > 0 ? (
        <View className="flex-row gap-3 border-t border-line pt-4">
          {figures.map((figure) => (
            <View key={figure.label} className="flex-1 gap-0.5">
              <Text className="text-xs text-slate-500">{figure.label}</Text>
              <Text className="text-2xl font-light text-ink">{figure.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** Operator, item, target… as set on the device now. */
function JobCard({ details }: { details: DeviceContext['current'] }) {
  return (
    <Card className="p-1.5">
      <Text className="px-3.5 pb-1 pt-3 text-base font-bold text-ink">Job details</Text>
      {details.map((detail) => (
        <View
          key={detail.id}
          className="min-h-[44px] flex-row items-center justify-between gap-3 px-3.5 py-2"
        >
          <Text className="text-sm text-slate-500">{detail.label}</Text>
          <Text className="flex-1 text-right text-base font-semibold text-ink">
            {typeof detail.value === 'number' ? formatQty(detail.value) : detail.value}
          </Text>
        </View>
      ))}
    </Card>
  );
}
