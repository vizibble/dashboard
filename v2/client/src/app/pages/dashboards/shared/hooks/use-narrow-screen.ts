import { useSyncExternalStore } from 'react';

/** Below this width the grid stops dragging and widgets are resized from their menu. */
export const TABLET_BELOW_PX = 1000;

const QUERY = `(max-width: ${TABLET_BELOW_PX - 1}px)`;

const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(QUERY);

  media.addEventListener('change', onChange);

  return () => media.removeEventListener('change', onChange);
};

/** Whether the screen is too narrow to drag widgets. */
export function useNarrowScreen() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}
