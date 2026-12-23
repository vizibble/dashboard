import type { ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { motion } from '@/shared/utils/motion';

type AppModalProps = {
  visible: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  dismissable?: boolean;
  children?: ReactNode;
};

export function AppModal({
  visible,
  title,
  description,
  onClose,
  dismissable = true,
  children,
}: AppModalProps) {
  const close = () => {
    if (dismissable) {
      onClose();
    }
  };

  return (
    <Modal animationType="fade" onRequestClose={close} transparent visible={visible}>
      <View className="flex-1 items-center justify-center px-6">
        <Pressable
          accessibilityLabel="Close dialog"
          accessibilityRole="button"
          className="absolute inset-0 bg-slate-950/50"
          onPress={close}
        />
        <Animated.View entering={motion.modalIn} style={{ width: '100%', maxWidth: 420 }}>
          <View
            accessibilityViewIsModal
            className="gap-5 rounded-3xl bg-white p-6 shadow-2xl dark:bg-slate-900"
          >
            <View className="gap-2">
              <Text className="text-lg font-bold text-ink dark:text-slate-100">{title}</Text>
              {description ? (
                <Text className="text-sm leading-5 text-slate-600 dark:text-slate-300">{description}</Text>
              ) : null}
            </View>
            {children}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}
