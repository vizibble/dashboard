import Constants from 'expo-constants';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authClient } from '@/features/auth/client';
import { OrganisationPicker } from '@/shared/components/organisation-picker';
import { Card } from '@/shared/components/ui/card';
import { ConfirmDialog } from '@/shared/components/ui/confirm-dialog';
import { Icon, type IconName } from '@/shared/components/ui/icon';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { useOrganisation } from '@/shared/context/organisation-context';
import { useNotificationPermission } from '@/shared/hooks/use-notifications';
import { useToast } from '@/shared/hooks/use-toast';
import { clearMobileCache } from '@/shared/lib/offline-cache';
import { initials } from '@/shared/utils/format';
import { colors } from '@/shared/utils/theme';

export function AccountPage() {
  const { data: session } = authClient.useSession();

  const { organisation, organisations } = useOrganisation();

  const notifications = useNotificationPermission();

  const toast = useToast();

  const insets = useSafeAreaInsets();

  const [isOrganisationOpen, setIsOrganisationOpen] = useState(false);

  const [isSignOutOpen, setIsSignOutOpen] = useState(false);

  const [isSigningOut, setIsSigningOut] = useState(false);

  const signOut = async () => {
    setIsSigningOut(true);
    try {
      const result = await authClient.signOut();

      if (result.error) {
        toast.error("Couldn't sign out", 'Try again.');

        return;
      }

      clearMobileCache();
      setIsSignOutOpen(false);
    } catch {
      toast.error("Couldn't sign out", 'Check your connection and try again.');
    } finally {
      setIsSigningOut(false);
    }
  };

  const enableNotifications = async () => {
    const token = await notifications.request();

    if (token) {
      toast.success('Notifications on');
    } else {
      toast.warning('Notifications are off', 'Turn them on in your phone settings.');
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-mist dark:bg-slate-950"
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 28 }}
    >
      <ScreenHeader title="Account" />

      <Card className="mb-6 flex-row items-center gap-4 p-5">
        <View className="size-14 items-center justify-center rounded-full bg-ink dark:bg-brand-500">
          <Text className="text-lg font-bold text-white">{initials(session?.user.name)}</Text>
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-lg font-bold text-ink dark:text-slate-100" numberOfLines={1}>
            {session?.user.name}
          </Text>
          <Text className="text-sm text-slate-500 dark:text-slate-400" numberOfLines={1}>
            {session?.user.email}
          </Text>
        </View>
      </Card>

      <SectionLabel>Workspace</SectionLabel>
      <Card className="mb-6 p-1.5">
        <Row
          icon="building"
          label="Organisation"
          value={organisation?.name ?? 'None'}
          onPress={organisations.length > 1 ? () => setIsOrganisationOpen(true) : undefined}
        />
        <Divider />
        <Row
          icon="bellBadge"
          label="Notifications"
          value={notifications.status === 'granted' ? 'On' : 'Off'}
          onPress={notifications.status === 'granted' ? undefined : () => void enableNotifications()}
        />
      </Card>

      <Card className="p-1.5">
        <Row destructive icon="logout" label="Sign out" onPress={() => setIsSignOutOpen(true)} />
      </Card>

      <Text className="mt-6 text-center text-xs text-slate-400">
        Vizibble {Constants.expoConfig?.version ?? ''}
      </Text>

      <OrganisationPicker onClose={() => setIsOrganisationOpen(false)} open={isOrganisationOpen} />
      <ConfirmDialog
        confirmLabel="Sign out"
        description="You can sign back in at any time."
        destructive
        isPending={isSigningOut}
        onClose={() => setIsSignOutOpen(false)}
        onConfirm={() => void signOut()}
        open={isSignOutOpen}
        title="Sign out?"
      />
    </ScrollView>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <Text className="mb-2 ml-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
      {children}
    </Text>
  );
}

function Divider() {
  return <View className="mx-4 h-px bg-line dark:bg-slate-800" />;
}

function Row({
  icon,
  label,
  value,
  onPress,
  destructive,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      className="min-h-[54px] flex-row items-center gap-3 rounded-2xl px-3.5 active:bg-mist dark:active:bg-slate-800"
      disabled={!onPress}
      onPress={onPress}
    >
      <View
        className={`size-9 items-center justify-center rounded-xl ${
          destructive ? 'bg-rose-50 dark:bg-rose-950' : 'bg-brand-100 dark:bg-slate-800'
        }`}
      >
        <Icon color={destructive ? colors.critical : colors.brandDark} name={icon} size={17} />
      </View>
      <Text
        className={`flex-1 text-base font-semibold ${
          destructive ? 'text-rose-600 dark:text-rose-400' : 'text-ink dark:text-slate-100'
        }`}
      >
        {label}
      </Text>
      {value ? (
        <Text className="max-w-[45%] text-sm text-slate-500 dark:text-slate-400" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress && !destructive ? <Icon color={colors.placeholder} name="chevronRight" size={14} /> : null}
    </Pressable>
  );
}
