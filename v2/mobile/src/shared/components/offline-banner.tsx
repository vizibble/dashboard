import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStaleSince } from '@/shared/lib/offline-cache';
import { timeAgo } from '@/shared/utils/format';

export function OfflineBanner() {
  const since = useStaleSince();

  const insets = useSafeAreaInsets();

  if (!since) {
    return null;
  }

  return (
    <View
      accessibilityLiveRegion="polite"
      className="absolute self-center rounded-full bg-ink px-4 py-2"
      pointerEvents="none"
      style={{ bottom: insets.bottom + 72 }}
    >
      <Text className="text-xs font-semibold text-white">
        Offline. Showing data from {timeAgo(new Date(since)).toLowerCase()}.
      </Text>
    </View>
  );
}
