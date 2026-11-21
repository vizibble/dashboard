import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { oauthProvider } from '@better-auth/oauth-provider';
import { betterAuth } from 'better-auth';
import { jwt, organization } from 'better-auth/plugins';

import { db } from '@/db/client';
import { databaseSchema } from '@/db/schema';
import { env } from '@/lib/config/env';
import { consumeRateLimit } from '@/lib/core/redis';
import {
  sendExistingAccountEmail,
  sendInvitationEmail,
  sendPasswordChangedEmail,
  sendResetPasswordEmail,
  sendVerificationEmail,
} from '@/lib/email/email';
import { updateSettingsQuery } from '@/models/settings.models';
import { ac, roles } from '@vizibble/shared/permissions';
import { timezoneSchema } from '@vizibble/shared/settings';

const ONE_HOUR = 60 * 60;

const PRODUCTION_TRUSTED_PROXIES = ['127.0.0.1/32', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];

/** Scopes an AI client may hold through Vera. Changing data is a separate, explicit consent. */
export const AI_READ_SCOPE = 'vizibble:read';
export const AI_WRITE_SCOPE = 'vizibble:write';
const OAUTH_SCOPES = ['openid', 'profile', 'email', 'offline_access', AI_READ_SCOPE, AI_WRITE_SCOPE];

// Vera's MCP endpoint is the only protected resource access tokens are issued for.
const aiResources = env.AI_INTEGRATIONS.enabled
  ? [
      {
        identifier: env.AI_INTEGRATIONS.mcpUrl,
        name: 'Vizibble AI',
        // Short-lived because JWT access tokens can't be revoked early. Disconnecting is
        // still immediate: the integration API re-checks the consent on every call.
        accessTokenTtl: 15 * 60,
        allowedScopes: OAUTH_SCOPES,
      },
    ]
  : [];

// Authentication
/** The timezone the setup form put in organisation metadata, if it is a valid IANA name. */
function timezoneFromMetadata(metadata: unknown): string | undefined {
  let value: unknown = metadata;

  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return undefined;
    }
  }
  if (typeof value !== 'object' || value === null || !('timezone' in value)) {
    return undefined;
  }
  const parsed = timezoneSchema.safeParse(value.timezone);

  return parsed.success ? parsed.data : undefined;
}

export const auth = betterAuth({
  appName: 'Vizibble',
  baseURL: env.BETTER_AUTH_URL,
  basePath: '/api/v2/auth',
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.FRONTEND_URL],

  // Social sign-in providers
  socialProviders:
    env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        }
      : undefined,

  // Database
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: databaseSchema,
  }),

  // Email and password authentication
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    requireEmailVerification: true,
    sendResetPassword: sendResetPasswordEmail,
    resetPasswordTokenExpiresIn: ONE_HOUR,
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: sendPasswordChangedEmail,
    onExistingUserSignUp: sendExistingAccountEmail,
  },

  // Email verification
  emailVerification: {
    sendVerificationEmail,
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: ONE_HOUR,
  },

  // Rate limiting (Redis-backed so limits hold across instances)
  rateLimit: {
    enabled: true,
    window: 60,
    max: 100,
    customStorage: { consume: consumeRateLimit },
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60, max: 3 },
      '/request-password-reset': { window: 15 * 60, max: 3 },
      '/reset-password': { window: 15 * 60, max: 5 },
      '/send-verification-email': { window: 15 * 60, max: 3 },
      '/verify-email': { window: 60, max: 10 },
    },
  },

  advanced: {
    ipAddress: {
      ipAddressHeaders: ['x-real-ip', 'x-forwarded-for'],
      // In production behind Docker Caddy / reverse proxy, loopback & docker subnets are trusted
      trustedProxies: env.isProduction ? PRODUCTION_TRUSTED_PROXIES : undefined,
    },
  },

  // The JWT plugin's own /token route issues session JWTs; only OAuth access tokens are wanted.
  disabledPaths: ['/token'],

  plugins: [
    // Signing keys and JWKS for OAuth access tokens (verified by Vera).
    jwt({ disableSettingJwtHeader: true }),
    // OAuth 2.1 authorization server for any MCP client (AI assistant) connecting to Vera.
    // Its routes are unreachable unless AI integrations are enabled (see app.ts).
    oauthProvider({
      loginPage: `${env.FRONTEND_URL}/login`,
      consentPage: `${env.FRONTEND_URL}/oauth/consent`,
      scopes: OAUTH_SCOPES,
      resources: aiResources,
      clientRegistrationDefaultResources: aiResources.map((r) => r.identifier),
      // MCP clients register themselves (RFC 7591) before the user signs in.
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      clientRegistrationDefaultScopes: OAUTH_SCOPES,
      // Native MCP clients (e.g. Claude Code) omit application_type and use loopback callbacks.
      clientRegistrationDefaultApplicationType: 'infer',
      // Clients arrive only through dynamic registration; users and sessions can never
      // create, edit or list OAuth clients or resources directly.
      clientPrivileges: () => false,
      resourcePrivileges: () => false,
      accessTokenExpiresIn: 15 * 60,
      refreshTokenExpiresIn: 30 * 24 * ONE_HOUR,
    }),
    // Organisation management
    organization({
      allowUserToCreateOrganization: true,
      creatorRole: 'owner',
      // Shared with the client plugin; see shared/permissions.ts.
      ac,
      roles,
      cancelPendingInvitationsOnReInvite: true,
      sendInvitationEmail,
      organizationHooks: {
        // Setup sends the creator's timezone in metadata; it becomes the organisation's setting.
        afterCreateOrganization: async ({ organization }) => {
          const timezone = timezoneFromMetadata(organization.metadata);

          if (!timezone) {
            return;
          }
          try {
            await updateSettingsQuery(organization.id, { timezone });
          } catch (error) {
            // The organisation exists either way; settings fall back to UTC until changed.
            console.warn('[settings] could not save initial timezone', error);
          }
        },
      },
    }),
  ],
});
