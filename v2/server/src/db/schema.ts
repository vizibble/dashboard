import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    activeOrganizationId: text('active_organization_id'),
  },
  (table) => [index('session_userId_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('account_userId_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export const organization = pgTable('organization', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  logo: text('logo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  metadata: text('metadata'),
});

/**
 * Organisation-wide settings, one row per organisation, one typed column per setting.
 * Kept out of Better Auth's `organization` table. A missing row means "all defaults".
 */
export const organisationSettings = pgTable('organisation_settings', {
  organizationId: text('organization_id')
    .primaryKey()
    .references(() => organization.id, { onDelete: 'cascade' }),
  // IANA zone for calendar days and time buckets. Telemetry itself is stored in UTC.
  timezone: text('timezone').default('UTC').notNull(),
  // Local time the production day starts (e.g. 06:00): "today", "yesterday", "this week"
  // and daily/weekly buckets run from this time rather than midnight.
  dayStart: time('day_start').default('00:00').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

/**
 * Named working shifts in local time. A shift whose end is not after its start crosses
 * midnight (22:00–06:00). Gaps between shifts are allowed (e.g. one 08:00–20:00 shift).
 */
export const organisationShift = pgTable(
  'organisation_shifts',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    startTime: time('start_time').notNull(),
    endTime: time('end_time').notNull(),
  },
  (table) => [
    check('organisation_shifts_not_empty_check', sql`${table.startTime} <> ${table.endTime}`),
    unique('organisation_shifts_organization_name_unique').on(table.organizationId, table.name),
  ],
);

export const member = pgTable(
  'member',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').default('member').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('member_organizationId_idx').on(table.organizationId),
    index('member_userId_idx').on(table.userId),
  ],
);

export const invitation = pgTable(
  'invitation',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role'),
    status: text('status').default('pending').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    inviterId: text('inviter_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [
    index('invitation_organizationId_idx').on(table.organizationId),
    index('invitation_email_idx').on(table.email),
  ],
);

// --- Better Auth jwt + oauth-provider plugins (generated by `bunx auth generate`) ---
// Signing keys and OAuth 2.1 authorization server for AI clients connecting through Vera.

export const jwks = pgTable('jwks', {
  id: text('id').primaryKey(),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  createdAt: timestamp('created_at').notNull(),
  expiresAt: timestamp('expires_at'),
  alg: text('alg'),
  crv: text('crv'),
});

export const oauthClient = pgTable(
  'oauth_client',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id').notNull().unique(),
    clientSecret: text('client_secret'),
    clientDiscoveryId: text('client_discovery_id'),
    disabled: boolean('disabled').default(false),
    skipConsent: boolean('skip_consent'),
    enableEndSession: boolean('enable_end_session'),
    subjectType: text('subject_type'),
    scopes: text('scopes').array(),
    clientCredentialsScopes: text('client_credentials_scopes').array().default([]),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at'),
    updatedAt: timestamp('updated_at'),
    name: text('name'),
    uri: text('uri'),
    icon: text('icon'),
    contacts: text('contacts').array(),
    tos: text('tos'),
    policy: text('policy'),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: text('redirect_uris').array().notNull(),
    postLogoutRedirectUris: text('post_logout_redirect_uris').array(),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: boolean('backchannel_logout_session_required'),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    applicationType: text('application_type'),
    jwks: text('jwks'),
    jwksUri: text('jwks_uri'),
    grantTypes: text('grant_types').array(),
    responseTypes: text('response_types').array(),
    requirePKCE: boolean('require_pkce'),
    dpopBoundAccessTokens: boolean('dpop_bound_access_tokens').default(false),
    referenceId: text('reference_id'),
    metadata: jsonb('metadata'),
  },
  (table) => [index('oauthClient_userId_idx').on(table.userId)],
);

export const oauthResource = pgTable('oauth_resource', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull().unique(),
  name: text('name').notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: text('allowed_scopes').array(),
  customClaims: jsonb('custom_claims'),
  dpopBoundAccessTokensRequired: boolean('dpop_bound_access_tokens_required').default(false),
  disabled: boolean('disabled').default(false),
  createdAt: timestamp('created_at'),
  updatedAt: timestamp('updated_at'),
  policyVersion: integer('policy_version').default(1),
  metadata: jsonb('metadata'),
});

export const oauthClientResource = pgTable(
  'oauth_client_resource',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResource.identifier, { onDelete: 'cascade' }),
    metadata: jsonb('metadata'),
    createdAt: timestamp('created_at'),
  },
  (table) => [
    uniqueIndex('oauthClientResource_clientId_resourceId_uidx').on(table.clientId, table.resourceId),
    index('oauthClientResource_clientId_idx').on(table.clientId),
    index('oauthClientResource_resourceId_idx').on(table.resourceId),
  ],
);

export const oauthRefreshToken = pgTable(
  'oauth_refresh_token',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => session.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').notNull(),
    revoked: timestamp('revoked'),
    rotatedAt: timestamp('rotated_at'),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: timestamp('rotation_replay_expires_at'),
    authTime: timestamp('auth_time'),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (table) => [
    index('oauthRefreshToken_clientId_idx').on(table.clientId),
    index('oauthRefreshToken_sessionId_idx').on(table.sessionId),
    index('oauthRefreshToken_userId_idx').on(table.userId),
    index('oauthRefreshToken_authorizationCodeId_idx').on(table.authorizationCodeId),
  ],
);

export const oauthAccessToken = pgTable(
  'oauth_access_token',
  {
    id: text('id').primaryKey(),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => session.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    refreshId: text('refresh_id').references(() => oauthRefreshToken.id, {
      onDelete: 'cascade',
    }),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').notNull(),
    revoked: timestamp('revoked'),
    confirmation: jsonb('confirmation'),
    scopes: text('scopes').array().notNull(),
  },
  (table) => [
    index('oauthAccessToken_clientId_idx').on(table.clientId),
    index('oauthAccessToken_sessionId_idx').on(table.sessionId),
    index('oauthAccessToken_userId_idx').on(table.userId),
    index('oauthAccessToken_authorizationCodeId_idx').on(table.authorizationCodeId),
    index('oauthAccessToken_refreshId_idx').on(table.refreshId),
  ],
);

export const oauthConsent = pgTable(
  'oauth_consent',
  {
    id: text('id').primaryKey(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClient.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    scopes: text('scopes').array().notNull(),
    createdAt: timestamp('created_at').notNull(),
    updatedAt: timestamp('updated_at').notNull(),
  },
  (table) => [
    index('oauthConsent_clientId_idx').on(table.clientId),
    index('oauthConsent_userId_idx').on(table.userId),
  ],
);

export const oauthClientAssertion = pgTable('oauth_client_assertion', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
});

export const location = pgTable(
  'locations',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, {
        onDelete: 'cascade',
      }),
    parentId: text('parent_id'),
    name: text('name').notNull(),
    canHaveChildren: boolean('can_have_children').default(false).notNull(),
  },
  (table) => [
    // Target of the composite (organization_id, id) foreign keys that keep children and devices in-org.
    unique('locations_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'locations_parent_same_organization_fk',
      columns: [table.organizationId, table.parentId],
      foreignColumns: [table.organizationId, table.id],
    }).onDelete('restrict'),
    check('locations_no_self_parent_check', sql`${table.id} <> ${table.parentId}`),
    index('locations_organization_parent_idx').on(table.organizationId, table.parentId),
  ],
);

export const deviceTemplate = pgTable(
  'device_templates',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [unique('device_templates_organization_id_id_unique').on(table.organizationId, table.id)],
);

/**
 * Catalogue of telemetry parameters users pick from when building a template.
 * Rows with a null organization are built-in and shared; others belong to one organisation.
 */
export const metricDefinition = pgTable(
  'metric_definitions',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').references(() => organization.id, {
      onDelete: 'cascade',
    }),
    key: text('key').notNull(),
    label: text('label').notNull(),
    unit: text('unit'),
    symbol: text('symbol'),
    dataType: text('data_type').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'metric_definitions_data_type_check',
      sql`${table.dataType} in ('number', 'integer', 'string', 'boolean')`,
    ),
    uniqueIndex('metric_definitions_builtin_key_unique')
      .on(table.key)
      .where(sql`${table.organizationId} is null`),
    uniqueIndex('metric_definitions_organization_key_unique')
      .on(table.organizationId, table.key)
      .where(sql`${table.organizationId} is not null`),
  ],
);

export const templateVersion = pgTable(
  'template_versions',
  {
    id: text('id').primaryKey(),
    // Copied from the template so devices can reference versions with an in-org foreign key.
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    // Enforced in-org by the composite foreign key below.
    templateId: text('template_id').notNull(),
    version: integer('version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('template_versions_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'template_versions_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    unique('template_versions_template_id_version_unique').on(table.templateId, table.version),
    check('template_versions_version_positive_check', sql`${table.version} > 0`),
  ],
);

export const templateMetric = pgTable(
  'template_metrics',
  {
    id: text('id').primaryKey(),
    templateVersionId: text('template_version_id')
      .notNull()
      .references(() => templateVersion.id, { onDelete: 'cascade' }),
    metricDefinitionId: text('metric_definition_id')
      .notNull()
      .references(() => metricDefinition.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('template_metrics_version_id_metric_definition_id_unique').on(
      table.templateVersionId,
      table.metricDefinitionId,
    ),
    index('template_metrics_metric_definition_id_idx').on(table.metricDefinitionId),
  ],
);

export const device = pgTable(
  'devices',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    deviceKey: text('device_key').notNull().unique(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    // References enforced in-org by the composite foreign keys below.
    templateVersionId: text('template_version_id').notNull(),
    // Cleared when the device is deleted, so deleted devices never pin a location.
    locationId: text('location_id'),
    // Last accepted ingest: the only connectivity evidence. Metric values are never used for it.
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'devices_active_has_location_check',
      sql`${table.deletedAt} is not null or ${table.locationId} is not null`,
    ),
    foreignKey({
      name: 'devices_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('restrict'),
    foreignKey({
      name: 'devices_template_version_same_organization_fk',
      columns: [table.organizationId, table.templateVersionId],
      foreignColumns: [templateVersion.organizationId, templateVersion.id],
    }).onDelete('restrict'),
    unique('devices_organization_id_id_unique').on(table.organizationId, table.id),
    index('devices_template_version_id_idx').on(table.templateVersionId),
    index('devices_location_id_idx').on(table.locationId),
  ],
);

/**
 * TimescaleDB hypertable on `timestamp` (see migration 0016). One reading per device,
 * metric and instant; the natural key doubles as the dominant query index.
 */
export const telemetry = pgTable(
  'telemetry',
  {
    deviceId: text('device_id')
      .notNull()
      .references(() => device.id, { onDelete: 'restrict' }),
    metricKey: text('metric_key').notNull(),
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
    valueNumeric: numeric('value_numeric', {
      precision: 30,
      scale: 10,
    }),
    valueText: text('value_text'),
    valueBoolean: boolean('value_boolean'),
  },
  (table) => [
    check(
      'telemetry_exactly_one_value_check',
      sql`num_nonnulls(${table.valueNumeric}, ${table.valueText}, ${table.valueBoolean}) = 1`,
    ),
    primaryKey({
      name: 'telemetry_pkey',
      columns: [table.deviceId, table.metricKey, table.timestamp],
    }),
    index('telemetry_timestamp_idx').on(table.timestamp),
  ],
);

/**
 * Saved dashboards. The dashboard-level time range is inherited by every widget
 * that does not override it. A custom range uses `time_from`/`time_to`; presets resolve
 * against the organisation timezone at query time.
 */
export const dashboard = pgTable(
  'dashboards',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    scope: text('scope').notNull(),
    locationId: text('location_id'),
    deviceId: text('device_id'),
    templateId: text('template_id'),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    visibility: text('visibility').default('organisation').notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
    timeRange: text('time_range').default('24h').notNull(),
    timeFrom: timestamp('time_from', { withTimezone: true }),
    timeTo: timestamp('time_to', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('dashboards_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'dashboards_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboards_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboards_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    check(
      'dashboards_scope_check',
      sql`${table.scope} in ('organisation', 'location', 'device', 'template')`,
    ),
    check('dashboards_visibility_check', sql`${table.visibility} in ('private', 'organisation')`),
    check(
      'dashboards_scope_target_check',
      sql`(${table.scope} = 'organisation' and num_nonnulls(${table.locationId}, ${table.deviceId}, ${table.templateId}) = 0)
        or (${table.scope} = 'location' and ${table.locationId} is not null and num_nonnulls(${table.deviceId}, ${table.templateId}) = 0)
        or (${table.scope} = 'device' and ${table.deviceId} is not null and num_nonnulls(${table.locationId}, ${table.templateId}) = 0)
        or (${table.scope} = 'template' and ${table.templateId} is not null and num_nonnulls(${table.locationId}, ${table.deviceId}) = 0)`,
    ),
    check(
      'dashboards_custom_range_check',
      sql`(${table.timeRange} = 'custom') = (${table.timeFrom} is not null and ${table.timeTo} is not null)
        and (${table.timeFrom} is null or ${table.timeFrom} < ${table.timeTo})`,
    ),
    // At most one default dashboard per scope target.
    uniqueIndex('dashboards_default_unique')
      .on(
        table.organizationId,
        table.scope,
        sql`coalesce(${table.locationId}, ${table.deviceId}, ${table.templateId}, '')`,
      )
      .where(sql`${table.isDefault}`),
    index('dashboards_organization_scope_idx').on(table.organizationId, table.scope),
  ],
);

/**
 * One visualisation on a dashboard. Query, presentation and layout are independent
 * column groups, so changing `type` never touches the telemetry query.
 * `time_range` null = use the dashboard range.
 */
export const dashboardWidget = pgTable(
  'dashboard_widgets',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    dashboardId: text('dashboard_id').notNull(),
    title: text('title').notNull(),
    type: text('type').notNull(),

    // Query
    metricKey: text('metric_key'),
    aggregation: text('aggregation'),
    bucketSize: text('bucket_size').default('auto').notNull(),
    splitByDevice: boolean('split_by_device').default(true).notNull(),
    // Headline values compare with the previous period; only applies to a value widget with a calculation.
    comparePrevious: boolean('compare_previous').default(true).notNull(),
    timeRange: text('time_range'),
    timeFrom: timestamp('time_from', { withTimezone: true }),
    timeTo: timestamp('time_to', { withTimezone: true }),
    // Map widgets: a device is placed at its latest readings of these two metrics.
    latitudeMetric: text('latitude_metric'),
    longitudeMetric: text('longitude_metric'),

    // Multi-metric / formula
    formula: text('formula'),
    unitOverride: text('unit_override'),

    // Presentation
    decimals: integer('decimals'),
    showUnit: boolean('show_unit').default(true).notNull(),
    showLegend: boolean('show_legend').default(true).notNull(),
    color: text('color'),
    minValue: numeric('min_value', { precision: 30, scale: 10 }),
    maxValue: numeric('max_value', { precision: 30, scale: 10 }),
    trueLabel: text('true_label'),
    falseLabel: text('false_label'),

    // Layout: position and size on a 12-column grid of fixed-height rows
    x: integer('x').default(0).notNull(),
    y: integer('y').default(0).notNull(),
    width: integer('width').default(4).notNull(),
    height: integer('height').default(2).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('dashboard_widgets_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'dashboard_widgets_dashboard_same_organization_fk',
      columns: [table.organizationId, table.dashboardId],
      foreignColumns: [dashboard.organizationId, dashboard.id],
    }).onDelete('cascade'),
    check(
      'dashboard_widgets_type_check',
      sql`${table.type} in ('kpi', 'stat', 'line', 'area', 'bar', 'gauge', 'radial', 'thermometer', 'level', 'battery', 'linear', 'compass', 'donut', 'indicator', 'state', 'table', 'map')`,
    ),
    check(
      'dashboard_widgets_aggregation_check',
      sql`${table.aggregation} in ('latest', 'raw', 'avg', 'min', 'max', 'sum', 'count')`,
    ),
    check(
      'dashboard_widgets_bucket_size_check',
      sql`${table.bucketSize} in ('auto', '1m', '5m', '15m', '1h', '6h', '1d', '1w')`,
    ),
    check(
      'dashboard_widgets_custom_range_check',
      sql`(${table.timeRange} is not distinct from 'custom') = (${table.timeFrom} is not null and ${table.timeTo} is not null)
        and (${table.timeFrom} is null or ${table.timeFrom} < ${table.timeTo})`,
    ),
    check(
      'dashboard_widgets_map_metrics_check',
      sql`(${table.type} = 'map') = (${table.latitudeMetric} is not null and ${table.longitudeMetric} is not null)`,
    ),
    check(
      'dashboard_widgets_layout_check',
      sql`${table.x} >= 0 and ${table.y} >= 0 and ${table.width} >= 1 and ${table.x} + ${table.width} <= 12
        and ${table.height} between 1 and 8`,
    ),
    check(
      'dashboard_widgets_decimals_check',
      sql`${table.decimals} is null or ${table.decimals} between 0 and 6`,
    ),
    index('dashboard_widgets_dashboard_position_idx').on(table.dashboardId, table.y, table.x),
  ],
);

/**
 * Public read-only link to one dashboard. At most one per dashboard: regenerating replaces
 * the token, so the old link stops working. Expired links are rejected, not deleted.
 */
export const dashboardShareLink = pgTable(
  'dashboard_share_links',
  {
    dashboardId: text('dashboard_id').primaryKey(),
    // Deleted with its dashboard, which is deleted with its organisation.
    organizationId: text('organization_id').notNull(),
    token: text('token').notNull(),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'dashboard_share_links_dashboard_same_organization_fk',
      columns: [table.organizationId, table.dashboardId],
      foreignColumns: [dashboard.organizationId, dashboard.id],
    }).onDelete('cascade'),
    uniqueIndex('dashboard_share_links_token_idx').on(table.token),
  ],
);

/**
 * Devices or locations a widget reads from. A widget with no rows follows its
 * dashboard's scope. Each row is exactly one device, one location (optionally with everything
 * inside it) or one template (every device on it).
 */
export const dashboardWidgetSource = pgTable(
  'dashboard_widget_sources',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    widgetId: text('widget_id').notNull(),
    deviceId: text('device_id'),
    locationId: text('location_id'),
    templateId: text('template_id'),
    includeChildLocations: boolean('include_child_locations').default(true).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'dashboard_widget_sources_widget_same_organization_fk',
      columns: [table.organizationId, table.widgetId],
      foreignColumns: [dashboardWidget.organizationId, dashboardWidget.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboard_widget_sources_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboard_widget_sources_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboard_widget_sources_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    check(
      'dashboard_widget_sources_one_target_check',
      sql`num_nonnulls(${table.deviceId}, ${table.locationId}, ${table.templateId}) = 1`,
    ),
    uniqueIndex('dashboard_widget_sources_widget_device_unique')
      .on(table.widgetId, table.deviceId)
      .where(sql`${table.deviceId} is not null`),
    uniqueIndex('dashboard_widget_sources_widget_location_unique')
      .on(table.widgetId, table.locationId)
      .where(sql`${table.locationId} is not null`),
    uniqueIndex('dashboard_widget_sources_widget_template_unique')
      .on(table.widgetId, table.templateId)
      .where(sql`${table.templateId} is not null`),
    index('dashboard_widget_sources_device_id_idx').on(table.deviceId),
    index('dashboard_widget_sources_location_id_idx').on(table.locationId),
    index('dashboard_widget_sources_template_id_idx').on(table.templateId),
  ],
);

/** Value bands for gauges, KPIs and charts (e.g. ≥ 80 → amber). */
export const dashboardWidgetThreshold = pgTable(
  'dashboard_widget_thresholds',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    widgetId: text('widget_id').notNull(),
    value: numeric('value', { precision: 30, scale: 10 }).notNull(),
    color: text('color').notNull(),
    label: text('label'),
  },
  (table) => [
    foreignKey({
      name: 'dashboard_widget_thresholds_widget_same_organization_fk',
      columns: [table.organizationId, table.widgetId],
      foreignColumns: [dashboardWidget.organizationId, dashboardWidget.id],
    }).onDelete('cascade'),
    unique('dashboard_widget_thresholds_widget_value_unique').on(table.widgetId, table.value),
  ],
);

export const oauthClientRelations = relations(oauthClient, ({ one, many }) => ({
  user: one(user, {
    fields: [oauthClient.userId],
    references: [user.id],
  }),
  oauthClientResources: many(oauthClientResource),
  oauthRefreshTokens: many(oauthRefreshToken),
  oauthAccessTokens: many(oauthAccessToken),
  oauthConsents: many(oauthConsent),
}));

export const oauthResourceRelations = relations(oauthResource, ({ many }) => ({
  oauthClientResources: many(oauthClientResource),
}));

export const oauthClientResourceRelations = relations(oauthClientResource, ({ one }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthClientResource.clientId],
    references: [oauthClient.clientId],
  }),
  oauthResource: one(oauthResource, {
    fields: [oauthClientResource.resourceId],
    references: [oauthResource.identifier],
  }),
}));

export const oauthRefreshTokenRelations = relations(oauthRefreshToken, ({ one, many }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthRefreshToken.clientId],
    references: [oauthClient.clientId],
  }),
  session: one(session, {
    fields: [oauthRefreshToken.sessionId],
    references: [session.id],
  }),
  user: one(user, {
    fields: [oauthRefreshToken.userId],
    references: [user.id],
  }),
  oauthAccessTokens: many(oauthAccessToken),
}));

export const oauthAccessTokenRelations = relations(oauthAccessToken, ({ one }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthAccessToken.clientId],
    references: [oauthClient.clientId],
  }),
  session: one(session, {
    fields: [oauthAccessToken.sessionId],
    references: [session.id],
  }),
  user: one(user, {
    fields: [oauthAccessToken.userId],
    references: [user.id],
  }),
  oauthRefreshToken: one(oauthRefreshToken, {
    fields: [oauthAccessToken.refreshId],
    references: [oauthRefreshToken.id],
  }),
}));

export const oauthConsentRelations = relations(oauthConsent, ({ one }) => ({
  oauthClient: one(oauthClient, {
    fields: [oauthConsent.clientId],
    references: [oauthClient.clientId],
  }),
  user: one(user, {
    fields: [oauthConsent.userId],
    references: [user.id],
  }),
}));

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  members: many(member),
  invitations: many(invitation),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

export const organizationRelations = relations(organization, ({ many }) => ({
  members: many(member),
  invitations: many(invitation),
  locations: many(location),
}));

export const memberRelations = relations(member, ({ one }) => ({
  organization: one(organization, {
    fields: [member.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [member.userId],
    references: [user.id],
  }),
}));

export const invitationRelations = relations(invitation, ({ one }) => ({
  organization: one(organization, {
    fields: [invitation.organizationId],
    references: [organization.id],
  }),
  user: one(user, {
    fields: [invitation.inviterId],
    references: [user.id],
  }),
}));

export const locationRelations = relations(location, ({ one, many }) => ({
  organization: one(organization, {
    fields: [location.organizationId],
    references: [organization.id],
  }),
  parent: one(location, {
    fields: [location.parentId],
    references: [location.id],
    relationName: 'locationHierarchy',
  }),
  children: many(location, { relationName: 'locationHierarchy' }),
  devices: many(device),
}));

export const deviceTemplateRelations = relations(deviceTemplate, ({ many }) => ({
  versions: many(templateVersion),
}));

export const templateVersionRelations = relations(templateVersion, ({ one, many }) => ({
  template: one(deviceTemplate, {
    fields: [templateVersion.templateId],
    references: [deviceTemplate.id],
  }),
  metrics: many(templateMetric),
  devices: many(device),
}));

export const templateMetricRelations = relations(templateMetric, ({ one }) => ({
  templateVersion: one(templateVersion, {
    fields: [templateMetric.templateVersionId],
    references: [templateVersion.id],
  }),
  definition: one(metricDefinition, {
    fields: [templateMetric.metricDefinitionId],
    references: [metricDefinition.id],
  }),
}));

export const metricDefinitionRelations = relations(metricDefinition, ({ many }) => ({
  templateMetrics: many(templateMetric),
}));

export const deviceRelations = relations(device, ({ one, many }) => ({
  location: one(location, {
    fields: [device.locationId],
    references: [location.id],
  }),
  templateVersion: one(templateVersion, {
    fields: [device.templateVersionId],
    references: [templateVersion.id],
  }),
  telemetry: many(telemetry),
}));

export const dashboardRelations = relations(dashboard, ({ many }) => ({
  widgets: many(dashboardWidget),
}));

export const dashboardWidgetRelations = relations(dashboardWidget, ({ one, many }) => ({
  dashboard: one(dashboard, {
    fields: [dashboardWidget.dashboardId],
    references: [dashboard.id],
  }),
  sources: many(dashboardWidgetSource),
  thresholds: many(dashboardWidgetThreshold),
}));

export const dashboardWidgetSourceRelations = relations(dashboardWidgetSource, ({ one }) => ({
  widget: one(dashboardWidget, {
    fields: [dashboardWidgetSource.widgetId],
    references: [dashboardWidget.id],
  }),
}));

export const telemetryRelations = relations(telemetry, ({ one }) => ({
  device: one(device, {
    fields: [telemetry.deviceId],
    references: [device.id],
  }),
}));

/**
 * Short-lived, single-use codes a signed-in user sends to the Vizibble WhatsApp number to
 * link it to their account. Only a SHA-256 hash of the code is stored.
 */
export const integrationLinkCode = pgTable(
  'integration_link_codes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Organisation picked when linking; becomes the conversation's default.
    organizationId: text('organization_id').references(() => organization.id, {
      onDelete: 'cascade',
    }),
    channel: text('channel').notNull(),
    codeHash: text('code_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('integration_link_codes_channel_check', sql`${table.channel} in ('whatsapp')`),
    index('integration_link_codes_user_id_idx').on(table.userId),
  ],
);

/**
 * A user's delegation to Vera for one external identity (one WhatsApp number).
 * Vera presents the grant token on every call; only its SHA-256 hash is stored, and
 * setting `revoked_at` blocks the very next call.
 */
export const integrationGrant = pgTable(
  'integration_grants',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    organizationId: text('organization_id').references(() => organization.id, {
      onDelete: 'set null',
    }),
    channel: text('channel').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    // SHA-256 of the normalised external id (E.164 phone number); one live grant per number.
    externalIdHash: text('external_id_hash').notNull(),
    // Masked external identity shown in the UI, e.g. "+91 •••••••321".
    externalLabel: text('external_label').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
  },
  (table) => [
    check('integration_grants_channel_check', sql`${table.channel} in ('whatsapp')`),
    index('integration_grants_user_id_idx').on(table.userId),
    uniqueIndex('integration_grants_live_external_id_unique')
      .on(table.channel, table.externalIdHash)
      .where(sql`${table.revokedAt} is null`),
  ],
);

// --- AI integrations (Vera) -------------------------------------------------

/**
 * A WhatsApp number linked to a user. The number is stored encrypted (needed to reply) with a
 * keyed hash for lookups; the grant token is encrypted because Vera must present it on every
 * call. Unlinking deletes the row. Chat text is never stored here: recent messages live in
 * Redis and expire on their own.
 */
export const aiWhatsappIdentity = pgTable(
  'ai_whatsapp_identities',
  {
    id: text('id').primaryKey(),
    externalIdHash: text('external_id_hash').notNull().unique(),
    externalIdEncrypted: text('external_id_encrypted').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    grantId: text('grant_id').notNull(),
    grantTokenEncrypted: text('grant_token_encrypted').notNull(),
    defaultOrganisationId: text('default_organisation_id'),
    // Organisation the user is currently asking about; re-validated on every call.
    activeOrganisationId: text('active_organisation_id'),
    linkedAt: timestamp('linked_at', { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  },
  (table) => [index('ai_whatsapp_identities_user_idx').on(table.userId)],
);

/**
 * A change the assistant proposed and is waiting for the user to approve. Holds the paused
 * run, encrypted. One per identity; a newer proposal replaces it. Expires after minutes.
 */
export const aiPendingApproval = pgTable(
  'ai_pending_approvals',
  {
    id: text('id').primaryKey(),
    identityId: text('identity_id')
      .notNull()
      .unique()
      .references(() => aiWhatsappIdentity.id, { onDelete: 'cascade' }),
    summary: text('summary').notNull(),
    stateEncrypted: text('state_encrypted').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('ai_pending_approvals_expires_idx').on(table.expiresAt)],
);

/** Audit of every tool run from any AI channel. Names and outcomes only, never inputs or data. */
export const aiToolCall = pgTable(
  'ai_tool_calls',
  {
    id: text('id').primaryKey(),
    channel: text('channel').notNull(),
    requestId: text('request_id'),
    userId: text('user_id').notNull(),
    organisationId: text('organisation_id'),
    clientId: text('client_id'),
    toolName: text('tool_name').notNull(),
    status: text('status').notNull(),
    errorCode: text('error_code'),
    errorMessage: text('error_message'),
    durationMs: integer('duration_ms').notNull(),
    resultBytes: integer('result_bytes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('ai_tool_calls_channel_check', sql`${table.channel} in ('mcp', 'whatsapp')`),
    check('ai_tool_calls_status_check', sql`${table.status} in ('ok', 'error')`),
    index('ai_tool_calls_user_created_idx').on(table.userId, table.createdAt),
    index('ai_tool_calls_created_idx').on(table.createdAt),
  ],
);

/** One row per WhatsApp delivery, so a redelivered webhook is never processed twice. No payload. */
export const aiWebhookEvent = pgTable(
  'ai_webhook_events',
  {
    id: text('id').primaryKey(),
    kind: text('kind').notNull(),
    // wamid for messages and statuses (a status shares its message's wamid, so kind is part of the key).
    externalId: text('external_id').notNull(),
    messageType: text('message_type'),
    status: text('status').notNull().default('received'),
    attempts: integer('attempts').default(0).notNull(),
    lastError: text('last_error'),
    receivedAt: timestamp('received_at', { withTimezone: true }).defaultNow().notNull(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    check('ai_webhook_events_kind_check', sql`${table.kind} in ('message', 'status')`),
    check(
      'ai_webhook_events_status_check',
      sql`${table.status} in ('received', 'processed', 'ignored', 'failed')`,
    ),
    uniqueIndex('ai_webhook_events_kind_external_unique').on(table.kind, table.externalId),
    index('ai_webhook_events_received_idx').on(table.receivedAt),
  ],
);

// --- Reports ---------------------------------------------------------------

/**
 * A scheduled email report. The schedule runs in `timezone`; `period` decides which window
 * of data each run covers.
 */
export const report = pgTable(
  'email_reports',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    subject: text('subject').notNull(),
    emailTitle: text('email_title').notNull(),
    previewText: text('preview_text'),
    senderName: text('sender_name'),
    enabled: boolean('enabled').default(true).notNull(),
    frequency: text('frequency').notNull(),
    sendTime: time('send_time').notNull(),
    dayOfMonth: integer('day_of_month'),
    period: text('period').notNull(),
    brandColor: text('brand_color').default('#3fafd5').notNull(),
    footerText: text('footer_text'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('email_reports_organization_id_id_unique').on(table.organizationId, table.id),
    check('email_reports_frequency_check', sql`${table.frequency} in ('daily', 'weekly', 'monthly')`),
    check(
      'email_reports_period_check',
      sql`${table.period} in ('yesterday', 'last_7_days', 'previous_week', 'last_30_days', 'previous_month', 'month_to_date')`,
    ),
    check(
      'email_reports_day_of_month_check',
      sql`(${table.frequency} = 'monthly') = (${table.dayOfMonth} is not null)
        and (${table.dayOfMonth} is null or ${table.dayOfMonth} between 1 and 28)`,
    ),
    index('email_reports_organization_idx').on(table.organizationId),
  ],
);

/** Days a weekly report goes out: 0 = Sunday … 6 = Saturday. */
export const reportWeekday = pgTable(
  'email_report_weekdays',
  {
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    weekday: integer('weekday').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.reportId, table.weekday] }),
    foreignKey({
      name: 'email_report_weekdays_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check('email_report_weekdays_weekday_check', sql`${table.weekday} between 0 and 6`),
  ],
);

export const reportRecipient = pgTable(
  'email_report_recipients',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    email: text('email').notNull(),
    kind: text('kind').default('to').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'email_report_recipients_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check('email_report_recipients_kind_check', sql`${table.kind} in ('to', 'cc', 'bcc')`),
    unique('email_report_recipients_report_email_unique').on(table.reportId, table.email),
  ],
);

/**
 * One content block in a report, in `position` order. Columns are grouped by the block
 * types that use them; unused ones stay null.
 */
export const reportBlock = pgTable(
  'email_report_blocks',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    position: integer('position').notNull(),
    type: text('type').notNull(),

    // Text: heading, text, button
    text: text('text'),
    html: text('html'),
    level: integer('level'),
    align: text('align'),

    // Data: kpi, chart, table, device_status
    title: text('title'),
    chartType: text('chart_type'),
    metricKey: text('metric_key'),
    aggregation: text('aggregation'),
    bucketSize: text('bucket_size'),
    splitByDevice: boolean('split_by_device'),
    color: text('color'),
    showDataTable: boolean('show_data_table'),
    showDevices: boolean('show_devices'),
    decimals: integer('decimals'),
    formula: text('formula'),
    unitOverride: text('unit_override'),

    // Layout: button, spacer
    linkUrl: text('link_url'),
    height: integer('height'),
  },
  (table) => [
    unique('email_report_blocks_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'email_report_blocks_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check(
      'email_report_blocks_type_check',
      sql`${table.type} in ('heading', 'text', 'kpi', 'chart', 'table', 'device_status', 'button', 'divider', 'spacer')`,
    ),
    unique('email_report_blocks_report_position_unique').on(table.reportId, table.position),
  ],
);

/** Devices, locations or templates a data block reads from. None = the whole organisation. */
export const reportBlockSource = pgTable(
  'email_report_block_sources',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    blockId: text('block_id').notNull(),
    deviceId: text('device_id'),
    locationId: text('location_id'),
    templateId: text('template_id'),
    includeChildLocations: boolean('include_child_locations').default(true).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'email_report_block_sources_block_same_organization_fk',
      columns: [table.organizationId, table.blockId],
      foreignColumns: [reportBlock.organizationId, reportBlock.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'email_report_block_sources_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'email_report_block_sources_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'email_report_block_sources_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    check(
      'email_report_block_sources_one_target_check',
      sql`num_nonnulls(${table.deviceId}, ${table.locationId}, ${table.templateId}) = 1`,
    ),
    index('email_report_block_sources_block_idx').on(table.blockId),
  ],
);

/** KPI cards and table columns: one metric each, in `position` order. */
export const reportBlockMetric = pgTable(
  'email_report_block_metrics',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    blockId: text('block_id').notNull(),
    position: integer('position').notNull(),
    label: text('label'),
    metricKey: text('metric_key').notNull(),
    aggregation: text('aggregation').notNull(),
    decimals: integer('decimals'),
    comparePrevious: boolean('compare_previous').default(true).notNull(),
    formula: text('formula'),
    unitOverride: text('unit_override'),
  },
  (table) => [
    foreignKey({
      name: 'email_report_block_metrics_block_same_organization_fk',
      columns: [table.organizationId, table.blockId],
      foreignColumns: [reportBlock.organizationId, reportBlock.id],
    }).onDelete('cascade'),
    check(
      'email_report_block_metrics_aggregation_check',
      sql`${table.aggregation} in ('latest', 'avg', 'min', 'max', 'sum', 'count')`,
    ),
    unique('email_report_block_metrics_block_position_unique').on(table.blockId, table.position),
  ],
);

/**
 * One execution of a report. `job_id` is the BullMQ job that produced it, so a retried job
 * reuses its run instead of logging a second one.
 */
export const reportRun = pgTable(
  'email_report_runs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    jobId: text('job_id'),
    trigger: text('trigger').notNull(),
    status: text('status').default('queued').notNull(),
    periodFrom: timestamp('period_from', { withTimezone: true }),
    periodTo: timestamp('period_to', { withTimezone: true }),
    recipientCount: integer('recipient_count').default(0).notNull(),
    error: text('error'),
    requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'email_report_runs_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check('email_report_runs_trigger_check', sql`${table.trigger} in ('scheduled', 'manual', 'test')`),
    check(
      'email_report_runs_status_check',
      sql`${table.status} in ('queued', 'rendering', 'sending', 'sent', 'failed', 'skipped')`,
    ),
    // A finished run has a finish time, and only a finished run does.
    check(
      'email_report_runs_finished_check',
      sql`(${table.status} in ('sent', 'failed', 'skipped')) = (${table.finishedAt} is not null)`,
    ),
    check(
      'email_report_runs_period_order_check',
      sql`${table.periodFrom} is null or ${table.periodTo} is null or ${table.periodFrom} < ${table.periodTo}`,
    ),
    check('email_report_runs_recipient_count_check', sql`${table.recipientCount} >= 0`),
    uniqueIndex('email_report_runs_job_id_unique').on(table.jobId),
    index('email_report_runs_report_created_idx').on(table.reportId, table.createdAt),
  ],
);

/**
 * A rule that watches devices: a parameter crossing a limit. It is checked on every new
 * reading (instant) or once per finished hour, day or week, comparing the newest reading or a
 * summary of that period.
 */
export const alertRule = pgTable(
  'alert_rules',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    severity: text('severity').default('warning').notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    metricKey: text('metric_key'),
    operator: text('operator').notNull(),
    threshold: numeric('threshold', { precision: 30, scale: 10 }).notNull(),
    frequency: text('frequency').default('instant').notNull(),
    calculation: text('calculation').default('latest').notNull(),
    formula: text('formula'),
    unitOverride: text('unit_override'),
    /** End of the last finished hour, day or week that was checked; null until the first check. */
    lastPeriodEnd: timestamp('last_period_end', { withTimezone: true }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('alert_rules_organization_id_id_unique').on(table.organizationId, table.id),
    check('alert_rules_severity_check', sql`${table.severity} in ('warning', 'critical')`),
    check('alert_rules_frequency_check', sql`${table.frequency} in ('instant', 'hourly', 'daily', 'weekly')`),
    check(
      'alert_rules_calculation_check',
      sql`${table.calculation} in ('latest', 'avg', 'min', 'max', 'sum')`,
    ),
    // Instant alerts read the newest value; the others summarise a period.
    check(
      'alert_rules_calculation_matches_frequency_check',
      sql`(${table.frequency} = 'instant') = (${table.calculation} = 'latest')`,
    ),
    check(
      'alert_rules_operator_check',
      sql`${table.operator} in ('above', 'at_or_above', 'below', 'at_or_below')`,
    ),
    index('alert_rules_organization_enabled_idx').on(table.organizationId, table.enabled),
  ],
);

/** Devices, locations or templates a rule watches. None = the whole organisation. */
export const alertRuleSource = pgTable(
  'alert_rule_sources',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    deviceId: text('device_id'),
    locationId: text('location_id'),
    templateId: text('template_id'),
    includeChildLocations: boolean('include_child_locations').default(true).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'alert_rule_sources_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'alert_rule_sources_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'alert_rule_sources_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'alert_rule_sources_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    check(
      'alert_rule_sources_one_target_check',
      sql`num_nonnulls(${table.deviceId}, ${table.locationId}, ${table.templateId}) = 1`,
    ),
    index('alert_rule_sources_rule_idx').on(table.ruleId),
  ],
);

export const alertRuleRecipient = pgTable(
  'alert_rule_recipients',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    email: text('email').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'alert_rule_recipients_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    unique('alert_rule_recipients_rule_email_unique').on(table.ruleId, table.email),
  ],
);

/**
 * Whether each device currently meets a rule's condition. Notifications fire only when this
 * changes, and the change is written with its event in one transaction, so a device is never
 * announced twice and never silently skipped.
 */
export const alertState = pgTable(
  'alert_states',
  {
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    deviceId: text('device_id').notNull(),
    status: text('status').notNull(),
    value: numeric('value', { precision: 30, scale: 10 }),
    changedAt: timestamp('changed_at', { withTimezone: true }).defaultNow().notNull(),
    checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ruleId, table.deviceId] }),
    foreignKey({
      name: 'alert_states_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'alert_states_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    check('alert_states_status_check', sql`${table.status} in ('ok', 'firing')`),
    // Device-side lookup for the cascade; the primary key only serves the rule side.
    index('alert_states_device_id_idx').on(table.deviceId),
  ],
);

/**
 * The history: every time a device started or stopped meeting a rule. The device name and
 * threshold are copied in, so history still reads correctly after either changes.
 */
export const alertEvent = pgTable(
  'alert_events',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    deviceId: text('device_id').references(() => device.id, { onDelete: 'set null' }),
    deviceName: text('device_name').notNull(),
    kind: text('kind').notNull(),
    value: numeric('value', { precision: 30, scale: 10 }),
    threshold: numeric('threshold', { precision: 30, scale: 10 }),
    periodFrom: timestamp('period_from', { withTimezone: true }),
    periodTo: timestamp('period_to', { withTimezone: true }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'alert_events_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    check('alert_events_kind_check', sql`${table.kind} in ('triggered', 'resolved')`),
    check(
      'alert_events_period_order_check',
      sql`${table.periodFrom} is null or ${table.periodTo} is null or ${table.periodFrom} < ${table.periodTo}`,
    ),
    index('alert_events_rule_occurred_idx').on(table.ruleId, table.occurredAt),
    index('alert_events_device_id_idx').on(table.deviceId),
    index('alert_events_pending_idx')
      .on(table.ruleId)
      .where(sql`${table.notifiedAt} is null`),
  ],
);

export const databaseSchema = {
  alertRule,
  alertRuleSource,
  alertRuleRecipient,
  alertState,
  alertEvent,
  user,
  session,
  account,
  verification,
  organization,
  organisationSettings,
  organisationShift,
  member,
  invitation,
  location,
  deviceTemplate,
  templateVersion,
  templateMetric,
  metricDefinition,
  device,
  telemetry,
  dashboardShareLink,
  dashboard,
  dashboardWidget,
  dashboardWidgetSource,
  dashboardWidgetThreshold,
  jwks,
  oauthClient,
  oauthResource,
  oauthClientResource,
  oauthRefreshToken,
  oauthAccessToken,
  oauthConsent,
  oauthClientAssertion,
  integrationLinkCode,
  integrationGrant,
  aiWhatsappIdentity,
  aiPendingApproval,
  aiToolCall,
  aiWebhookEvent,
  report,
  reportWeekday,
  reportRecipient,
  reportBlock,
  reportBlockSource,
  reportBlockMetric,
  reportRun,
};

export const dashboardWidgetThresholdRelations = relations(dashboardWidgetThreshold, ({ one }) => ({
  widget: one(dashboardWidget, {
    fields: [dashboardWidgetThreshold.widgetId],
    references: [dashboardWidget.id],
  }),
}));
