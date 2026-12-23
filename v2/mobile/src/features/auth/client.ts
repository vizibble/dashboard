import { expoClient } from '@better-auth/expo/client';
import { organizationClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';

import { ac, roles } from '@vizibble/shared/permissions';

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiBaseUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not configured.');
}

export const authClient = createAuthClient({
  baseURL: apiBaseUrl,
  basePath: '/api/v2/auth',
  plugins: [expoClient({ scheme: 'vizibble', storage: SecureStore }), organizationClient({ ac, roles })],
});
