import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ToastMessage } from '../../hooks/use-toast';
import { motion } from '../../utils/motion';

type ToastViewportProps = {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
};

const toastStyles = {
  success: 'border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950',
  error: 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950',
  warning: 'border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950',
  info: 'border-sky-200 bg-sky-50 dark:border-sky-900 dark:bg-sky-950',
} as const;

const titleStyles = {
  success: 'text-emerald-900 dark:text-emerald-100',
  error: 'text-rose-900 dark:text-rose-100',
  warning: 'text-amber-900 dark:text-amber-100',
  info: 'text-sky-900 dark:text-sky-100',
} as const;

export function ToastViewport({ toasts, onDismiss }: ToastViewportProps) {
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: insets.top + 8,
        left: 16,
        right: 16,
        zIndex: 1000,
      }}
    >
      {toasts.map((toast) => (
        <Animated.View key={toast.id} entering={motion.toastIn} exiting={motion.toastOut} className="mb-2">
          <Pressable
            accessibilityLabel={`${toast.title}${toast.description ? `. ${toast.description}` : ''}. Dismiss notification`}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            className={`rounded-xl border px-4 py-3 shadow-lg ${toastStyles[toast.variant]}`}
            onPress={() => onDismiss(toast.id)}
          >
            <Text className={`text-sm font-bold ${titleStyles[toast.variant]}`}>{toast.title}</Text>
            {toast.description ? (
              <Text className="mt-1 text-sm leading-5 text-slate-700 dark:text-slate-200">
                {toast.description}
              </Text>
            ) : null}
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}
