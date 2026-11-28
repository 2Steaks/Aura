/**
 * Auto-hiding controls (ticket 05): visible → fading → hidden after a quiet spell, and visible
 * again at once on any touch, pointer movement, key press or focus. It only runs while `active`
 * (sound playing, no overlay open, focus not inside the controls); otherwise the controls stay.
 */
import { useEffect, useState } from 'react';

export type IdleState = 'visible' | 'fading' | 'hidden';

/** How long the fade itself takes before the controls count as hidden, ms. */
export const FADE_MS = 1600;

const ACTIVITY = ['pointermove', 'pointerdown', 'keydown', 'focusin', 'touchstart', 'wheel'];

export function useIdle(delaySeconds: number, active: boolean): IdleState {
  const [state, setState] = useState<IdleState>('visible');

  useEffect(() => {
    if (!active) return;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (fadeTimer) clearTimeout(fadeTimer);
      if (hideTimer) clearTimeout(hideTimer);
      fadeTimer = setTimeout(() => {
        setState('fading');
        hideTimer = setTimeout(() => setState('hidden'), FADE_MS);
      }, delaySeconds * 1000);
    };
    const wake = () => {
      setState('visible');
      schedule();
    };
    for (const type of ACTIVITY) window.addEventListener(type, wake, { passive: true });
    schedule();
    return () => {
      if (fadeTimer) clearTimeout(fadeTimer);
      if (hideTimer) clearTimeout(hideTimer);
      for (const type of ACTIVITY) window.removeEventListener(type, wake);
      // Inactive: the controls show (React batches this with whatever made it inactive).
      setState('visible');
    };
  }, [delaySeconds, active]);

  return active ? state : 'visible';
}
