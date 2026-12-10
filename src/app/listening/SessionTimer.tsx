/**
 * The session timer (ticket 06): how long this session has been playing, quiet and small. It
 * counts listening time only: from when sound actually started, not from the tap, and not the
 * pauses within the session's grace (refinement ticket 10). Ticks once a second.
 */
import { useEffect, useState } from 'react';
import { clockTime, duration } from '../format.ts';
import { useServices } from '../services.ts';
import type { Listened } from './controller.ts';
import styles from './ListeningView.module.css';

export function SessionTimer({ listened }: { readonly listened: Listened }) {
  const { now } = useServices();
  const [time, setTime] = useState(now);
  useEffect(() => {
    const timer = setInterval(() => setTime(now()), 1000);
    return () => clearInterval(timer);
  }, [now]);
  const elapsed = listened.ms + (listened.since === null ? 0 : Math.max(0, time - listened.since));
  return (
    <p className={styles.timer} aria-label={`Listening for ${duration(elapsed)}`}>
      {clockTime(elapsed)}
    </p>
  );
}
