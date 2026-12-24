import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/shared/components/ui/button';

type RootErrorBoundaryProps = {
  error: Error;
  retry: () => void;
};

export function RootErrorBoundary({ error, retry }: RootErrorBoundaryProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityLiveRegion="assertive"
      className="flex-1 items-center justify-center bg-slate-50 px-6 dark:bg-slate-950"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View className="w-full max-w-[420px] gap-5" accessibilityRole="summary">
        <View className="gap-2">
          <Text className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Vizibble could not open
          </Text>
          <Text className="text-base leading-6 text-slate-600 dark:text-slate-300">
            Something unexpected happened. Try reopening this screen.
          </Text>
          {__DEV__ ? (
            <Text selectable className="text-xs leading-5 text-rose-700 dark:text-rose-400">
              {error.message}
            </Text>
          ) : null}
        </View>
        <Button label="Try again" onPress={retry} />
      </View>
    </View>
  );
}
