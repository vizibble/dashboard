import { Link, Stack } from 'expo-router';
import { Text, View } from 'react-native';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Oops!' }} />
      <View className="flex-1 items-center justify-center bg-mist p-5 dark:bg-slate-950">
        <Text className="text-xl font-bold text-slate-900 dark:text-slate-100">
          This screen doesn’t exist.
        </Text>

        <Link href="/" className="mt-4 p-4">
          <Text className="text-sm font-semibold text-brand-700">Go to home screen</Text>
        </Link>
      </View>
    </>
  );
}
