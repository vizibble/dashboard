import { pushTokenSchema } from '@vizibble/shared/push';
import { routes } from '@vizibble/shared/routes';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { z } from 'zod';

import { useToast } from '@/shared/hooks/use-toast';
import { apiFetch } from '@/shared/lib/api';

const PUSH_TOKEN_KEY = 'vizibble.push-token';

if (Platform.OS !== 'web') {
  // Show alerts that arrive while the app is open, too.
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
  });
}

/** Android needs the channel before it will ask for permission or give out a push token. */
async function createAlertChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Alerts',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

/** Tells the server this phone should get the signed-in user's alerts. */
async function registerPushToken() {
  await createAlertChannel();

  // Set by `eas init`; the schema keeps Expo's untyped config out of the app's types.
  const projectId = z
    .object({ eas: z.object({ projectId: z.string() }) })
    .safeParse(Constants.expoConfig?.extra).data?.eas.projectId;

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });

  await apiFetch(routes.push.token, z.undefined(), {
    method: 'PUT',
    body: JSON.stringify(pushTokenSchema.parse({ token })),
  });
  await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
}

/** Call before signing out, while the session still works. */
export async function removePushToken() {
  const token = await SecureStore.getItemAsync(PUSH_TOKEN_KEY);

  if (!token) {
    return;
  }
  await apiFetch(routes.push.token, z.undefined(), {
    method: 'DELETE',
    body: JSON.stringify({ token }),
  });
  await SecureStore.deleteItemAsync(PUSH_TOKEN_KEY);
}

/** Keeps the server's token current and opens the alert when a notification is tapped. */
export function usePushNotifications(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || Platform.OS === 'web') {
      return;
    }
    void Notifications.getPermissionsAsync()
      .then((result) => (String(result.status) === 'granted' ? registerPushToken() : undefined))
      // No push service here (simulator, Expo Go): the app works without it.
      .catch(() => undefined);

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const alertId = response.notification.request.content.data?.alertId;

      if (typeof alertId === 'string') {
        router.push(`/alert/${encodeURIComponent(alertId)}` as Href);
      }
    });

    return () => subscription.remove();
  }, [signedIn]);
}

export function useNotificationPermission() {
  const [status, setStatus] = useState<string>('unknown');

  const toast = useToast();

  useEffect(() => {
    void Notifications.getPermissionsAsync().then((result) => setStatus(result.status));
  }, []);

  const enable = async () => {
    try {
      await createAlertChannel();
      const result = await Notifications.requestPermissionsAsync();

      setStatus(String(result.status));
      if (String(result.status) !== 'granted') {
        toast.warning('Notifications are off', 'Turn them on in your phone settings.');

        return;
      }
      await registerPushToken();
      toast.success('Notifications on');
    } catch {
      toast.error("Couldn't turn on notifications", 'Check your connection and try again.');
    }
  };

  return { status, enable };
}
