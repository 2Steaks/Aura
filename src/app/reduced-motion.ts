/** Whether to reduce motion: the listener's setting, or the system's when set to follow it. */
import { useSyncExternalStore } from 'react';
import type { ReducedMotionSetting } from './settings.ts';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(listener: () => void): () => void {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

const systemPrefers = () => window.matchMedia(QUERY).matches;

export function useReducedMotion(setting: ReducedMotionSetting): boolean {
  const system = useSyncExternalStore(subscribe, systemPrefers);
  return setting === 'system' ? system : setting === 'on';
}
