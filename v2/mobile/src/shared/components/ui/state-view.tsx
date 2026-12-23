import { ActivityIndicator, Text, View } from 'react-native';

import { colors } from '@/shared/utils/theme';
import { Button } from './button';
import { Card } from './card';
import { Icon, type IconName } from './icon';

export function LoadingState({ label }: { label: string }) {
  return (
    <View className="items-center gap-3 py-16">
      <ActivityIndicator color={colors.brand} size="large" />
      <Text className="text-sm text-slate-500 dark:text-slate-400">{label}</Text>
    </View>
  );
}

type EmptyStateProps = {
  title: string;
  description?: string;
  icon?: IconName;
  onRetry?: () => void;
};

export function EmptyState({ title, description, icon = 'dashboard', onRetry }: EmptyStateProps) {
  return (
    <Card className="items-center gap-2 px-6 py-9">
      <View className="mb-1 size-14 items-center justify-center rounded-2xl bg-brand-100 dark:bg-slate-800">
        <Icon color={colors.brand} name={onRetry ? 'wifiOff' : icon} size={24} />
      </View>
      <Text className="text-center text-base font-bold text-ink dark:text-slate-100">{title}</Text>
      {description ? (
        <Text className="text-center text-sm leading-5 text-slate-500 dark:text-slate-400">
          {description}
        </Text>
      ) : null}
      {onRetry ? <Button className="mt-3 px-6" label="Try again" onPress={onRetry} /> : null}
    </Card>
  );
}
