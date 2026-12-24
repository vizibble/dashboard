import { useEffect, useState } from 'react';

/** The value, once it has stopped changing for `delay` ms. Typing doesn't trigger work on every key. */
export function useDebouncedValue<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);

    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return settled;
}
