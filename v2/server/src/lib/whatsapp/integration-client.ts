import {
  integrationMeSchema,
  organisationAccessSchema,
  whatsappLinkResultSchema,
} from '@vizibble/shared/integrations';
import axios, { type AxiosInstance } from 'axios';
import { z } from 'zod';

import { aiEnv as env } from '@/lib/config/ai-config';

/**
 * The few calls the WhatsApp assistant makes to this server's own integration API directly
 * (linking, identity, charts). Everything else goes through Vera, the MCP server. Using the
 * HTTP API rather than the database keeps the role and organisation checks in one place.
 */

export type Delegation = { kind: 'grant'; grantToken: string };

export type ApiErrorCode =
  'delegation_revoked' | 'forbidden' | 'not_found' | 'invalid_request' | 'unavailable';

export class VizibbleApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'VizibbleApiError';
  }
}

const KNOWN_CODES: Partial<Record<number, ApiErrorCode>> = {
  401: 'delegation_revoked',
  403: 'forbidden',
  404: 'not_found',
};

const codeFor = (status: number): ApiErrorCode => {
  const known = KNOWN_CODES[status];

  if (known) {
    return known;
  }

  return status >= 400 && status < 500 ? 'invalid_request' : 'unavailable';
};

let http: AxiosInstance | undefined;

function client() {
  http ??= axios.create({
    baseURL: `${env().VIZIBBLE_API_URL}/api/v2/integrations/v1`,
    timeout: 20_000,
    headers: { authorization: `Bearer ${env().VIZIBBLE_SERVICE_TOKEN}`, accept: 'application/json' },
    validateStatus: () => true,
  });

  return http;
}

const delegationHeaders = (d?: Delegation): Record<string, string> =>
  d ? { 'x-vizibble-delegation': 'grant', 'x-vizibble-grant': d.grantToken } : {};

function fail(status: number, data: unknown): never {
  let message = 'Request failed';

  const body = (data instanceof ArrayBuffer ? safeJson(data) : data) as { error?: string } | null;

  if (body && typeof body.error === 'string') {
    message = body.error;
  }
  const code = codeFor(status);

  throw new VizibbleApiError(
    code,
    code === 'unavailable' ? 'Vizibble is temporarily unavailable.' : message,
    status,
  );
}

function safeJson(buffer: ArrayBuffer) {
  try {
    return JSON.parse(Buffer.from(buffer).toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

async function call<T>(
  request: { method: 'GET' | 'POST' | 'DELETE'; path: string; delegation?: Delegation; body?: unknown },
  schema: z.ZodType<T>,
): Promise<T> {
  try {
    const response = await client().request<{ data?: unknown } | null>({
      method: request.method,
      url: request.path,
      data: request.body,
      headers: delegationHeaders(request.delegation),
    });

    if (response.status >= 400) {
      fail(response.status, response.data);
    }

    return schema.parse(response.data?.data ?? null);
  } catch (error) {
    if (error instanceof VizibbleApiError) {
      throw error;
    }
    throw new VizibbleApiError('unavailable', 'Vizibble is temporarily unavailable.');
  }
}

export const vizibble = {
  me: (d: Delegation) => call({ method: 'GET', path: 'me', delegation: d }, integrationMeSchema),

  /** Confirms the user belongs to the organisation (the check behind switching organisation). */
  organisation: (d: Delegation, organisationId: string) =>
    call(
      { method: 'GET', path: `organisations/${encodeURIComponent(organisationId)}`, delegation: d },
      organisationAccessSchema,
    ),

  /** Exchanges a single-use link code (sent by the user over WhatsApp) for a grant. */
  completeWhatsappLink: (code: string, phoneNumber: string) =>
    call(
      { method: 'POST', path: 'whatsapp/link', body: { code, phone_number: phoneNumber } },
      whatsappLinkResultSchema,
    ),

  /** The user typed "unlink" on WhatsApp. */
  revokeGrant: (d: Delegation) => call({ method: 'DELETE', path: 'whatsapp/grant', delegation: d }, z.null()),

  /** A PNG of one time-series query, drawn by the same renderer the email reports use. */
  async renderChart(
    d: Delegation,
    organisationId: string,
    body: { query: Record<string, unknown>; chart_type: 'line' | 'area' | 'bar' },
  ): Promise<Buffer> {
    try {
      const response = await client().request<ArrayBuffer>({
        method: 'POST',
        url: `organisations/${encodeURIComponent(organisationId)}/charts`,
        data: body,
        // Named so the integration API's audit trail records it as the chart tool.
        headers: { ...delegationHeaders(d), 'x-vizibble-tool': 'send_chart' },
        responseType: 'arraybuffer',
      });

      if (response.status >= 400) {
        fail(response.status, response.data);
      }

      return Buffer.from(response.data);
    } catch (error) {
      if (error instanceof VizibbleApiError) {
        throw error;
      }
      throw new VizibbleApiError('unavailable', 'Vizibble is temporarily unavailable.');
    }
  },
};

export type VizibbleClient = typeof vizibble;
