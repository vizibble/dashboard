import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { expo } from '@better-auth/expo';
import { oauthProvider } from '@better-auth/oauth-provider';
import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { jwt, organization } from 'better-auth/plugins';

import { db } from '@/db/client';
import { databaseSchema } from '@/db/schema';
import { env } from '@/lib/config/env';
import { logger } from '@/lib/core/logger';
import { consumeRateLimit } from '@/lib/core/redis';
import {
  sendExistingAccountEmail,
  sendInvitationEmail,
  sendPasswordChangedEmail,
  sendResetPasswordEmail,
  sendVerificationEmail,
} from '@/lib/email/email';
import { removeUnusedAvatar, removeUnusedLogo } from '@/lib/media/image-cleanup';
import { insertDefaultOptionsQuery } from '@/models/lists.models';
import { isSoleOwnerQuery, updateSettingsQuery } from '@/models/organisation.models';
import { deleteAccountMessage, SOLE_OWNER } from '@vizibble/shared/auth';
import { timezoneSchema } from '@vizibble/shared/organisation';
import { ac, roles } from '@vizibble/shared/permissions';

const ONE_HOUR = 60 * 60;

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
  trustedOrigins: [env.FRONTEND_URL, 'vizibble://'],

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

  // A replaced or removed profile photo is deleted from storage.
  databaseHooks: {
    user: {
      update: {
        after: async (user, ctx) => {
          // The session was read before this update, so it still holds the previous photo.
          const previous = ctx?.context.session?.user;

          if (previous?.id === user.id && previous.image !== user.image) {
            await removeUnusedAvatar(previous.image);
          }
        },
      },
    },
  },

  // Account deletion. Asks for the password, or a recent sign-in when there is none (Google).
  user: {
    deleteUser: {
      enabled: true,
      beforeDelete: async ({ id }) => {
        if (await isSoleOwnerQuery(id)) {
          throw new APIError('BAD_REQUEST', { code: SOLE_OWNER, message: deleteAccountMessage(SOLE_OWNER) });
        }
      },
      afterDelete: ({ image }) => removeUnusedAvatar(image),
    },
  },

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
      '/delete-user': { window: 15 * 60, max: 5 },
    },
  },

  // The limits above are per IP. This one is per account, so many addresses cannot take turns
  // guessing one password.
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const email = (ctx.body as { email?: unknown } | undefined)?.email;

      if (ctx.path !== '/sign-in/email' || typeof email !== 'string') {
        return;
      }
      const { allowed } = await consumeRateLimit(`sign-in-account:${email.trim().toLowerCase()}`, {
        window: 15 * 60,
        max: 10,
      });

      if (!allowed) {
        throw new APIError('TOO_MANY_REQUESTS', {
          message: 'Too many sign-in attempts. Please wait 15 minutes.',
        });
      }
    }),
  },

  advanced: {
    ipAddress: {
      // Caddy overwrites these with the single client IP and the API is only reachable through Caddy,
      // so no trustedProxies: that list would discard clients on private addresses as if they were proxies.
      ipAddressHeaders: ['x-real-ip', 'x-forwarded-for'],
    },
  },

  // The JWT plugin's own /token route issues session JWTs; only OAuth access tokens are wanted.
  disabledPaths: ['/token'],

  plugins: [
    // Lets the mobile app's requests (no browser Origin header) pass the origin check.
    expo(),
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
        afterDeleteOrganization: async ({ organization }) => {
          await removeUnusedLogo(organization.logo);
        },
        afterCreateOrganization: async ({ organization }) => {
          try {
            await insertDefaultOptionsQuery(organization.id);
          } catch (error) {
            // The organisation exists either way; its lists just start empty.
            logger.warn('Could not add the default list entries', { error });
          }
          // Setup sends the creator's timezone in metadata; it becomes the organisation's setting.
          const timezone = timezoneFromMetadata(organization.metadata);

          if (!timezone) {
            return;
          }
          try {
            await updateSettingsQuery(organization.id, { timezone });
          } catch (error) {
            // The organisation exists either way; settings fall back to UTC until changed.
            logger.warn('Could not save the initial timezone', { error });
          }
        },
      },
    }),
  ],
});
