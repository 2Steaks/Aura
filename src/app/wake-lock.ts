/**
 * Keep the screen awake while playing (ticket 13), where the browser offers the Screen Wake
 * Lock API. Browsers release the lock whenever the page is hidden, so it is asked for again
 * when the page comes back. Where the API is missing or refuses, nothing happens: the screen
 * simply sleeps as usual.
 */
import { useEffect } from 'react';

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

interface WakeLockNavigator {
  wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
}

export function useWakeLock(wanted: boolean): void {
  useEffect(() => {
    const api = (navigator as WakeLockNavigator).wakeLock;
    if (!wanted || !api) return;
    let lock: WakeLockSentinelLike | null = null;
    let active = true;
    const acquire = () => {
      if (document.hidden) return;
      api
        .request('screen')
        .then((sentinel) => {
          if (active) lock = sentinel;
          else void sentinel.release();
        })
        .catch(() => {
          // Refused (battery saver, permissions policy): the screen sleeps as usual.
        });
    };
    const onVisibility = () => {
      if (!document.hidden) acquire();
    };
    acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      void lock?.release().catch(() => {});
    };
  }, [wanted]);
}
