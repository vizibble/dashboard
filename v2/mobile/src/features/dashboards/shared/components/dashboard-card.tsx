import type { Dashboard } from '@vizibble/shared/dashboards';
import { router, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/shared/components/ui/card';
import { Icon } from '@/shared/components/ui/icon';
import { colors } from '@/shared/utils/theme';

export function DashboardCard({ dashboard }: { dashboard: Dashboard }) {
  return (
    <Pressable
      accessibilityLabel={`Open dashboard ${dashboard.name}`}
      accessibilityRole="button"
      className="active:opacity-80"
      onPress={() => router.push(`/dashboard/${encodeURIComponent(dashboard.id)}` as Href)}
    >
      <Card className="min-h-[64px] flex-row items-center gap-3 p-4">
        <View className="flex-1 gap-0.5">
          <Text className="text-base font-bold text-ink" numberOfLines={1}>
            {dashboard.name}
          </Text>
          {dashboard.description ? (
            <Text className="text-sm text-slate-500" numberOfLines={1}>
              {dashboard.description}
            </Text>
          ) : null}
        </View>
        <Icon color={colors.placeholder} name="chevronRight" size={15} />
      </Card>
    </Pressable>
  );
}
