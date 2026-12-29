import { useEffect, useState } from 'react';

/** Whole seconds until a time, counting down to 0. */
export function useSecondsLeft(until: Date) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(timer);
  }, [until]);

  return Math.max(0, Math.round((until.getTime() - now) / 1000));
}
