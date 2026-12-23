import type { DeviceStatus } from '@vizibble/shared/analytics';

/** Status label and indicator tone for a device's connection. */
export function connectivity(status: DeviceStatus['status'] | undefined) {
  if (status === 'online') {
    return { tone: 'green', label: 'Online' } as const;
  }
  if (status === 'offline') {
    return { tone: 'red', label: 'Offline' } as const;
  }

  return { tone: 'gray', label: 'Not seen yet' } as const;
}
