import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Device time, re-read every `intervalMs` (aligned to the interval) and on return to the foreground.
 * Screens derive durations from saved timestamps with it; nothing is counted up.
 */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const current = Date.now();
      timer = setTimeout(
        () => {
          setNow(Date.now());
          schedule();
        },
        intervalMs - (current % intervalMs) + 5,
      );
    };
    schedule();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [intervalMs]);
  return now;
}
