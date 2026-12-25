export * from './activity';
export * from './alerts';
export * from './auth';
export * from './context';
export * from './dashboards';
export * from './devices';
export * from './entries';
export * from './integrations';
export * from './job-cards';
export * from './lists';
export * from './locations';
export * from './oauth';
export * from './organisation';
export * from './push';
export * from './reports';
export * from './sources';
export * from './telemetry';
export * from './templates';
export * from './whatsapp';

import { alertEvent, alertRule, alertRuleRecipient, alertState } from './alerts';
import { account, session, user, verification } from './auth';
import { deviceContext } from './context';
import {
  dashboard,
  dashboardShareLink,
  dashboardWidget,
  dashboardWidgetThreshold,
  defaultDashboard,
} from './dashboards';
import { device } from './devices';
import { entryValue } from './entries';
import { integrationGrant, integrationLinkCode } from './integrations';
import { jobCard } from './job-cards';
import { parameterOption, parameterOptionValue } from './lists';
import { location } from './locations';
import {
  jwks,
  oauthAccessToken,
  oauthClient,
  oauthClientAssertion,
  oauthClientResource,
  oauthConsent,
  oauthRefreshToken,
  oauthResource,
} from './oauth';
import { invitation, member, organisationShift, organization } from './organisation';
import { pushToken } from './push';
import { report, reportRecipient, reportRun, reportWeekday } from './reports';
import { target } from './sources';
import { telemetry } from './telemetry';
import { deviceTemplate, parameter, templateParameter } from './templates';
import { aiPendingApproval, aiToolCall, aiWebhookEvent, aiWhatsappIdentity } from './whatsapp';

export const databaseSchema = {
  alertRule,
  alertRuleRecipient,
  alertState,
  alertEvent,
  pushToken,
  user,
  session,
  account,
  verification,
  organization,
  organisationShift,
  member,
  invitation,
  location,
  deviceTemplate,
  parameter,
  templateParameter,
  deviceContext,
  jobCard,
  parameterOption,
  parameterOptionValue,
  entryValue,
  device,
  telemetry,
  dashboardShareLink,
  dashboard,
  defaultDashboard,
  dashboardWidget,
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
  reportRun,
  target,
};
