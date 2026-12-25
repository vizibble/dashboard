import { TIME_RANGE_LABELS } from '@vizibble/shared/format';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import logo from '../../../../assets/images/logo.png';

import { useAlerts } from '@/features/alerts/shared/hooks';
import { useDeviceStatuses } from '@/features/devices/shared/hooks';
import { OrganisationPicker } from '@/shared/components/organisation-picker';
import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { OrganisationPill } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { useOrganisation } from '@/shared/context/organisation-context';
import { colors } from '@/shared/utils/theme';
import { useDashboards } from '../shared/hooks/use-dashboard-queries';
import type { Dashboard } from '../shared/types';
import { NeedsAttention } from './components/needs-attention';

export function DashboardListPage() {
  const organisationContext = useOrganisation();

  const { organisation, organisations } = organisationContext;

  const dashboardsQuery = useDashboards(organisation?.id);

  const statusesQuery = useDeviceStatuses(organisation?.id);

  const alertsQuery = useAlerts(organisation?.id);

  const [isOrganisationOpen, setIsOrganisationOpen] = useState(false);

  const insets = useSafeAreaInsets();

  const isLoading = organisationContext.isLoading || (Boolean(organisation) && dashboardsQuery.isPending);

  const refresh = () => {
    void organisationContext.refetch();
    if (organisation) {
      void dashboardsQuery.refetch();
      void statusesQuery.refetch();
      void alertsQuery.refetch();
    }
  };

  const devices = statusesQuery.data?.devices ?? [];

  const online = devices.filter((device) => device.status === 'online').length;

  const emptyContent = () => {
    if (isLoading) {
      return <LoadingState label="Loading your dashboards…" />;
    }
    if (organisationContext.isError) {
      return (
        <EmptyState
          title="Couldn't load your organisation"
          description="Check your connection and try again."
          onRetry={() => void organisationContext.refetch()}
        />
      );
    }
    if (!organisation) {
      return (
        <EmptyState
          title="No organisation yet"
          description="Set up your organisation in Vizibble on the web, then come back here."
          icon="building"
        />
      );
    }
    if (dashboardsQuery.isError) {
      return (
        <EmptyState
          title="Couldn't load dashboards"
          description={dashboardsQuery.error.message}
          onRetry={() => void dashboardsQuery.refetch()}
        />
      );
    }

    return (
      <EmptyState title="No dashboards yet" description="Create a dashboard on the web to see it here." />
    );
  };

  return (
    <View className="flex-1 bg-mist">
      <FlatList
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 20,
          paddingTop: insets.top + 12,
          paddingBottom: 28,
        }}
        data={organisation ? (dashboardsQuery.data ?? []) : []}
        ItemSeparatorComponent={() => <View className="h-3" />}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={emptyContent}
        ListHeaderComponent={
          <View className="mb-4">
            <View className="mb-6 flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Image
                  accessibilityIgnoresInvertColors
                  className="size-8 rounded-lg"
                  source={logo}
                  style={{ width: 32, height: 32 }}
                />
                <Text className="text-lg font-bold tracking-tight text-ink">Vizibble</Text>
              </View>
              {organisation ? (
                <OrganisationPill
                  name={organisation.name}
                  onPress={organisations.length > 1 ? () => setIsOrganisationOpen(true) : undefined}
                />
              ) : null}
            </View>

            {organisation ? (
              <View className="mb-7 gap-3">
                <Pressable
                  accessibilityLabel={`${online} of ${devices.length} devices online. Open devices`}
                  accessibilityRole="button"
                  className="active:opacity-90"
                  onPress={() => router.push('/devices')}
                >
                  <View className="rounded-2xl bg-brand-500 p-5">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-sm font-semibold text-brand-900">Devices online</Text>
                      <View className="size-9 items-center justify-center rounded-full bg-white/40">
                        <Icon color="#082f3b" name="wifi" size={17} />
                      </View>
                    </View>
                    <View className="mt-3 flex-row items-baseline gap-1">
                      <Text className="text-5xl font-light text-brand-900">
                        {statusesQuery.data ? online : '–'}
                      </Text>
                      <Text className="text-xl font-light text-brand-900">
                        / {statusesQuery.data ? devices.length : '–'}
                      </Text>
                    </View>
                    <View className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/40">
                      <View
                        className="h-full rounded-full bg-white"
                        style={{ width: `${devices.length ? (online / devices.length) * 100 : 0}%` }}
                      />
                    </View>
                  </View>
                </Pressable>
                <NeedsAttention alerts={alertsQuery.data} statuses={devices} />
              </View>
            ) : null}

            {organisation ? (
              <View className="flex-row items-baseline justify-between">
                <Text className="text-xl font-bold text-ink">Dashboards</Text>
                {dashboardsQuery.data?.length ? (
                  <Text className="text-sm text-slate-500">{dashboardsQuery.data.length}</Text>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        refreshControl={
          <RefreshControl
            onRefresh={refresh}
            refreshing={organisationContext.isLoading || dashboardsQuery.isRefetching}
            tintColor={colors.brand}
          />
        }
        renderItem={({ item }) => <DashboardCard dashboard={item} />}
      />
      <OrganisationPicker onClose={() => setIsOrganisationOpen(false)} open={isOrganisationOpen} />
    </View>
  );
}

function DashboardCard({ dashboard }: { dashboard: Dashboard }) {
  return (
    <Pressable
      accessibilityLabel={`Open dashboard ${dashboard.name}`}
      accessibilityRole="button"
      className="active:opacity-80"
      onPress={() => router.push(`/dashboard/${encodeURIComponent(dashboard.id)}` as Href)}
    >
      <Card className="flex-row items-center gap-4 p-4">
        <View className="size-12 items-center justify-center rounded-2xl bg-brand-100">
          <Icon color={colors.brand} name="dashboard" size={21} />
        </View>
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="shrink text-base font-bold text-ink" numberOfLines={1}>
              {dashboard.name}
            </Text>
            {dashboard.is_default ? <Icon color={colors.warning} name="star" size={12} /> : null}
          </View>
          <Text className="text-sm text-slate-500" numberOfLines={1}>
            {dashboard.description || TIME_RANGE_LABELS[dashboard.time_range]}
          </Text>
        </View>
        <Icon color={colors.placeholder} name="chevronRight" size={15} />
      </Card>
    </Pressable>
  );
}
