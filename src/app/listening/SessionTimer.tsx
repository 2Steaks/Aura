/**
 * The session timer (ticket 06): how long this session has been playing, quiet and small. It
 * counts from when sound actually started, not from the tap, and ticks once a second.
 */
import { useEffect, useState } from 'react';
import { clockTime, duration } from '../format.ts';
import { useServices } from '../services.ts';
import styles from './ListeningView.module.css';

export function SessionTimer({ startedAt }: { readonly startedAt: number }) {
  const { now } = useServices();
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setTime(now()), 1000);
    return () => clearInterval(timer);
  }, [now]);
  const elapsed = Math.max(0, time - startedAt);
  return (
    <p className={styles.timer} aria-label={`Listening for ${duration(elapsed)}`}>
      {clockTime(elapsed)}
    </p>
  );
}
