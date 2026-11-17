import { useEffect, useState } from 'react';

/**
 * Shows one element full screen, e.g. a dashboard on a plant-floor TV. Attach `target` as the
 * element's ref. Tracks the browser's state, so leaving with Esc is reflected too.
 * `supported` is false where the Fullscreen API is unavailable.
 */
export function useFullscreen() {
  const [element, setElement] = useState<HTMLElement | null>(null);

  const [active, setActive] = useState(false);

  useEffect(() => {
    const sync = () => setActive(element !== null && document.fullscreenElement === element);

    document.addEventListener('fullscreenchange', sync);

    return () => document.removeEventListener('fullscreenchange', sync);
  }, [element]);

  const toggle = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();

      return;
    }
    void element?.requestFullscreen();
  };

  return { target: setElement, active, toggle, supported: document.fullscreenEnabled };
}
