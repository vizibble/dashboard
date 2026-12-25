import { alertCondition } from '@vizibble/shared/alerts';
import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/shared/components/ui/card';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { EmptyState, LoadingState } from '@/shared/components/ui/state-view';
import { StatusPill } from '@/shared/components/ui/status-pill';
import { useOrganisation } from '@/shared/context/organisation-context';
import { timeAgo } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';
import { useAlert, useAlertEvents } from '../shared/hooks';

export function AlertDetailPage() {
  const { alertId } = useLocalSearchParams<{ alertId: string }>();

  const { organisation } = useOrganisation();

  const insets = useSafeAreaInsets();

  const alertQuery = useAlert(organisation?.id, alertId);

  const eventsQuery = useAlertEvents(organisation?.id, alertId);

  const alert = alertQuery.data;

  const retry = () => {
    void alertQuery.refetch();
    void eventsQuery.refetch();
  };

  const history = () => {
    if (eventsQuery.isPending) {
      return <LoadingState label="Loading history…" />;
    }
    if (eventsQuery.isError) {
      return <EmptyState onRetry={retry} title="Couldn't load history" />;
    }
    if (eventsQuery.data.length === 0) {
      return <EmptyState icon="alerts" title="Never triggered" />;
    }

    return (
      <Card className="p-1.5">
        {eventsQuery.data.map((event) => (
          <View key={event.id} className="min-h-[60px] flex-row items-center gap-3 px-3.5 py-2">
            <View className="flex-1 gap-0.5">
              <Text className="text-sm font-semibold text-ink" numberOfLines={1}>
                {event.device_name}
              </Text>
              <Text className="text-xs text-slate-500">
                {timeAgo(event.occurred_at)}
                {(event.text ?? event.value !== null)
                  ? ` · ${event.text ?? event.value?.toLocaleString()}`
                  : ''}
              </Text>
            </View>
            <StatusPill
              label={event.kind === 'triggered' ? 'Triggered' : 'Resolved'}
              tone={event.kind === 'triggered' ? 'red' : 'green'}
            />
          </View>
        ))}
      </Card>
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
      <ScreenHeader
        back
        subtitle={alert ? alertCondition(alert) : undefined}
        title={alert?.name ?? 'Alert'}
      />
      {alertQuery.isError ? (
        <EmptyState onRetry={retry} title="Couldn't load alert" />
      ) : (
        <View className="gap-3">
          <Text className="text-xl font-bold text-ink">History</Text>
          {history()}
        </View>
      )}
    </ScrollView>
  );
}
