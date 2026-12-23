import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';

const PUSH_TOKEN_KEY = 'vizibble.push-token';

export function useNotificationPermission() {
  const [status, setStatus] = useState<string>('unknown');

  useEffect(() => {
    void Notifications.getPermissionsAsync().then((result) => setStatus(result.status));
  }, []);

  const request = async () => {
    const result = await Notifications.requestPermissionsAsync();

    setStatus(String(result.status));
    if (String(result.status) !== 'granted') {
      return null;
    }

    const token = await Notifications.getExpoPushTokenAsync();

    await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token.data);

    return token.data;
  };

  return { status, request };
}
