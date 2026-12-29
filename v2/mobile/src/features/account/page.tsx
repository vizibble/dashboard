import { LEGAL_URLS } from '@vizibble/shared/legal';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { openBrowserAsync } from 'expo-web-browser';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authClient } from '@/features/auth/client';
import { OrganisationPicker } from '@/shared/components/organisation-picker';
import { Card } from '@/shared/components/ui/card';
import { ConfirmDialog } from '@/shared/components/ui/confirm-dialog';
import { Icon, type IconName } from '@/shared/components/ui/icon';
import { ScreenHeader } from '@/shared/components/ui/screen-header';
import { useOrganisation } from '@/shared/context/organisation-context';
import { removePushToken, useNotificationPermission } from '@/shared/hooks/use-notifications';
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
      // Best effort: a phone that is offline can still sign out.
      await removePushToken().catch(() => undefined);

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

  return (
    <ScrollView
      className="flex-1 bg-mist"
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: 28 }}
    >
      <ScreenHeader title="Account" />

      <Card className="mb-6 flex-row items-center gap-4 p-5">
        <View className="size-14 items-center justify-center rounded-full bg-ink">
          <Text className="text-lg font-bold text-white">{initials(session?.user.name)}</Text>
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-lg font-bold text-ink" numberOfLines={1}>
            {session?.user.name}
          </Text>
          <Text className="text-sm text-slate-500" numberOfLines={1}>
            {session?.user.email}
          </Text>
        </View>
      </Card>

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
          onPress={notifications.status === 'granted' ? undefined : () => void notifications.enable()}
        />
      </Card>

      <Card className="mb-6 p-1.5">
        <Row
          icon="privacy"
          label="Privacy Policy"
          onPress={() => void openBrowserAsync(LEGAL_URLS.privacy)}
        />
        <Divider />
        <Row
          icon="document"
          label="Terms of Service"
          onPress={() => void openBrowserAsync(LEGAL_URLS.terms)}
        />
      </Card>

      <Card className="p-1.5">
        <Row destructive icon="logout" label="Sign out" onPress={() => setIsSignOutOpen(true)} />
        <Divider />
        <Row destructive icon="trash" label="Delete account" onPress={() => router.push('/delete-account')} />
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

function Divider() {
  return <View className="mx-4 h-px bg-line" />;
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
      className="min-h-[54px] flex-row items-center gap-3 rounded-2xl px-3.5 active:bg-mist"
      disabled={!onPress}
      onPress={onPress}
    >
      <View
        className={`size-9 items-center justify-center rounded-xl ${
          destructive ? 'bg-rose-50' : 'bg-brand-100'
        }`}
      >
        <Icon color={destructive ? colors.critical : colors.brandDark} name={icon} size={17} />
      </View>
      <Text className={`flex-1 text-base font-semibold ${destructive ? 'text-rose-600' : 'text-ink'}`}>
        {label}
      </Text>
      {value ? (
        <Text className="max-w-[45%] text-sm text-slate-500" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress && !destructive ? <Icon color={colors.placeholder} name="chevronRight" size={14} /> : null}
    </Pressable>
  );
}
