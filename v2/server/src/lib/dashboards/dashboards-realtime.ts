import type { Server as HttpServer } from 'node:http';

import { createAdapter } from '@socket.io/redis-adapter';
import {
  MAX_REALTIME_SUBSCRIPTIONS,
  REALTIME_PATH,
  realtimeOrganisationIdSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type SubscribeResult,
} from '@vizibble/shared/dashboards';
import { roleHasPermission } from '@vizibble/shared/permissions';
import { fromNodeHeaders } from 'better-auth/node';
import { Server, type Socket } from 'socket.io';

import { auth } from '@/lib/auth/auth';
import { env } from '@/lib/config/env';
import { logger } from '@/lib/core/logger';
import { createRedisConnection } from '@/lib/core/redis';
import { findMembershipQuery } from '@/models/organisation.models';

type SocketData = { userId: string };

type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type RealtimeSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

/** Session and memberships are re-checked this often; lost access closes the room or socket. */
const REVALIDATE_MS = 5 * 60_000;

/** Bursts of readings for one organisation become one notice per window. */
const COALESCE_MS = 1_000;

let io: RealtimeServer | null = null;

const organisationRoom = (organisationId: string) => `org:${organisationId}`;

function roomOrganisations(socket: RealtimeSocket) {
  return [...socket.rooms].filter((room) => room.startsWith('org:')).map((room) => room.slice(4));
}

async function sessionUserId(socket: RealtimeSocket) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(socket.handshake.headers),
  });

  return session?.user.emailVerified ? session.user.id : null;
}

/** Members whose role can read telemetry may watch an organisation. */
async function canWatch(userId: string, organisationId: string) {
  const membership = await findMembershipQuery(organisationId, userId);

  return roleHasPermission(membership?.role, { telemetry: ['read'] });
}

async function subscribe(socket: RealtimeSocket, rawOrganisationId: unknown): Promise<SubscribeResult> {
  const parsed = realtimeOrganisationIdSchema.safeParse(rawOrganisationId);

  if (!parsed.success) {
    return { ok: false, error: 'Invalid organisation' };
  }
  const organisationId = parsed.data;

  const joined = roomOrganisations(socket);

  if (joined.includes(organisationId)) {
    return { ok: true };
  }
  if (joined.length >= MAX_REALTIME_SUBSCRIPTIONS) {
    return { ok: false, error: 'Too many subscriptions' };
  }
  if (!(await canWatch(socket.data.userId, organisationId))) {
    return { ok: false, error: 'Organisation access denied' };
  }
  await socket.join(organisationRoom(organisationId));

  return { ok: true };
}

/** Signed out, unverified, removed from an organisation or demoted: stop sending to it. */
async function revalidate(socket: RealtimeSocket) {
  if ((await sessionUserId(socket)) !== socket.data.userId) {
    socket.disconnect(true);

    return;
  }
  for (const organisationId of roomOrganisations(socket)) {
    if (!(await canWatch(socket.data.userId, organisationId))) {
      await socket.leave(organisationRoom(organisationId));
      socket.emit('revoked', organisationId);
    }
  }
}

function onConnection(socket: RealtimeSocket) {
  socket.on('subscribe', (organisationId, ack) => {
    if (typeof ack !== 'function') {
      return;
    }
    subscribe(socket, organisationId)
      .then(ack)
      .catch(() => ack({ ok: false, error: 'Subscription failed' }));
  });
  socket.on('unsubscribe', (organisationId) => {
    const parsed = realtimeOrganisationIdSchema.safeParse(organisationId);

    if (parsed.success) {
      void socket.leave(organisationRoom(parsed.data));
    }
  });

  const timer = setInterval(() => {
    revalidate(socket).catch(() => socket.disconnect(true));
  }, REVALIDATE_MS);

  socket.on('disconnect', () => clearInterval(timer));
}

/**
 * Attaches Socket.IO to the API's HTTP server. Rooms are shared across API instances
 * through Redis, so a reading ingested on one instance reaches sockets on every other.
 */
export function attachRealtime(httpServer: HttpServer) {
  const server: RealtimeServer = new Server(httpServer, {
    path: REALTIME_PATH,
    cors: { origin: env.FRONTEND_URL, credentials: true },
    // Clients only send subscribe/unsubscribe with an id.
    maxHttpBufferSize: 4 * 1024,
    pingInterval: 25_000,
    pingTimeout: 20_000,
  });

  // ioredis reconnects on its own, but an 'error' event without a listener crashes the process.
  const publisher = createRedisConnection();

  const subscriber = publisher.duplicate();

  for (const connection of [publisher, subscriber]) {
    connection.on('error', (error: Error) => logger.warn('Realtime Redis connection error', { error }));
  }
  server.adapter(createAdapter(publisher, subscriber));

  server.use((socket, next) => {
    if (socket.handshake.headers.origin !== env.FRONTEND_URL) {
      next(new Error('Origin not allowed'));

      return;
    }
    sessionUserId(socket)
      .then((userId) => {
        if (!userId) {
          next(new Error('Authentication required'));

          return;
        }
        socket.data.userId = userId;
        next();
      })
      .catch(() => next(new Error('Authentication failed')));
  });
  server.on('connection', onConnection);

  io = server;

  return server;
}

const pending = new Map<string, Set<string>>();

function flush(organisationId: string) {
  const deviceIds = pending.get(organisationId);

  pending.delete(organisationId);
  if (!io || !deviceIds) {
    return;
  }
  io.to(organisationRoom(organisationId)).emit('telemetry', {
    organisation_id: organisationId,
    device_ids: [...deviceIds],
  });
}

/**
 * Tells watchers of an organisation that a device has new readings. Fire-and-forget:
 * notifications must never slow down or fail ingest.
 */
export function notifyTelemetry(organisationId: string, deviceId: string) {
  const deviceIds = pending.get(organisationId);

  if (deviceIds) {
    deviceIds.add(deviceId);

    return;
  }
  pending.set(organisationId, new Set([deviceId]));
  setTimeout(() => flush(organisationId), COALESCE_MS);
}
