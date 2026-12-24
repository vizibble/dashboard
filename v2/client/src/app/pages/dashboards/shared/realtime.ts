import {
  REALTIME_PATH,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type TelemetryNotice,
} from '@vizibble/shared/dashboards';
import { io, type Socket } from 'socket.io-client';

import { API_BASE_URL } from '@/app/shared/utils/api/config';

type RealtimeSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
type NoticeListener = (notice: TelemetryNotice) => void;

/** After the server refuses the handshake (e.g. expired session), retry this slowly. */
const REFUSED_RETRY_MS = 30_000;

let socket: RealtimeSocket | null = null;

let refusedRetry: ReturnType<typeof setTimeout> | null = null;

const subscriptions = new Map<string, Set<NoticeListener>>();

const statusListeners = new Set<() => void>();

function notifyStatus() {
  for (const listener of statusListeners) {
    listener();
  }
}

function subscribeRoom(organisationId: string) {
  socket?.emit('subscribe', organisationId, () => undefined);
}

/** One connection per tab, opened on first use. Socket.IO handles backoff and reconnects. */
function ensureSocket(): RealtimeSocket {
  if (socket) {
    return socket;
  }
  const created: RealtimeSocket = io(API_BASE_URL.replace(/\/+$/, ''), {
    path: REALTIME_PATH,
    withCredentials: true,
    reconnectionDelay: 1_000,
    reconnectionDelayMax: 30_000,
    randomizationFactor: 0.5,
  });

  created.on('connect', () => {
    // Rooms don't survive a reconnect; rejoin every organisation still watched.
    for (const organisationId of subscriptions.keys()) {
      subscribeRoom(organisationId);
    }
    notifyStatus();
  });
  created.on('disconnect', notifyStatus);
  created.on('connect_error', () => {
    notifyStatus();
    // A refused handshake is not retried by Socket.IO itself.
    if (!created.active && !refusedRetry && subscriptions.size > 0) {
      refusedRetry = setTimeout(() => {
        refusedRetry = null;
        created.connect();
      }, REFUSED_RETRY_MS);
    }
  });
  created.on('telemetry', (notice) => {
    for (const listener of subscriptions.get(notice.organisation_id) ?? []) {
      listener(notice);
    }
  });
  created.on('revoked', (organisationId) => subscriptions.delete(organisationId));

  socket = created;

  return created;
}

/** Calls `listener` when an organisation's devices send readings. Returns the unsubscribe. */
export function watchOrganisationTelemetry(organisationId: string, listener: NoticeListener) {
  const current = ensureSocket();

  let listeners = subscriptions.get(organisationId);

  if (!listeners) {
    listeners = new Set();
    subscriptions.set(organisationId, listeners);
    if (current.connected) {
      subscribeRoom(organisationId);
    }
  }
  listeners.add(listener);

  return () => {
    const remaining = subscriptions.get(organisationId);

    remaining?.delete(listener);
    if (remaining?.size === 0) {
      subscriptions.delete(organisationId);
      socket?.emit('unsubscribe', organisationId);
    }
  };
}

/** Whether the live connection is up. */
export function isRealtimeConnected() {
  return socket?.connected ?? false;
}

/** Subscribes to live connection changes. Returns the function that unsubscribes. */
export function onRealtimeStatus(listener: () => void) {
  statusListeners.add(listener);

  return () => {
    statusListeners.delete(listener);
  };
}
