import { Text, View } from 'react-native';

import { colors } from '@/shared/utils/theme';
import { Button } from './button';
import { Card } from './card';
import { Icon, type IconName } from './icon';
import { Mascot } from './mascot';

export function LoadingState({ label }: { label: string }) {
  return (
    <View accessibilityRole="progressbar" className="items-center gap-3 py-12">
      <Mascot size={96} />
      <Text className="text-sm text-slate-500">{label}</Text>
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
      <View className="mb-1 size-14 items-center justify-center rounded-2xl bg-brand-100">
        <Icon color={colors.brand} name={onRetry ? 'wifiOff' : icon} size={24} />
      </View>
      <Text className="text-center text-base font-bold text-ink">{title}</Text>
      {description ? (
        <Text className="text-center text-sm leading-5 text-slate-500">{description}</Text>
      ) : null}
      {onRetry ? <Button className="mt-3 px-6" label="Try again" onPress={onRetry} /> : null}
    </Card>
  );
}
