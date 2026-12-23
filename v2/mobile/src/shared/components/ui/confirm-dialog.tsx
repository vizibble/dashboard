import { View } from 'react-native';

import { AppModal } from './app-modal';
import { Button } from './button';

type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  isPending?: boolean;
  confirmDisabled?: boolean;
};

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  destructive = false,
  isPending = false,
  confirmDisabled = false,
}: ConfirmDialogProps) {
  return (
    <AppModal
      description={description}
      dismissable={!isPending}
      onClose={onClose}
      title={title}
      visible={open}
    >
      <View className="flex-row gap-3">
        <Button
          className="flex-1"
          disabled={isPending}
          label="Cancel"
          onPress={onClose}
          variant="secondary"
        />
        <Button
          className="flex-1"
          disabled={confirmDisabled}
          label={confirmLabel}
          loading={isPending}
          onPress={onConfirm}
          variant={destructive ? 'destructive' : 'primary'}
        />
      </View>
    </AppModal>
  );
}
