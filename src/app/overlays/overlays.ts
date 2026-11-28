/**
 * The overlay stack (ticket 05): secondary screens open over the Listening view, never instead
 * of it. The stack lives in the browser's history, so the back gesture or button closes the top
 * overlay rather than leaving AURA, and the address shows the top one (`#settings`).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export const OVERLAY_IDS = [
  'menu',
  'settings',
  'explorer',
  'favourites',
  'save-favourite',
  'history',
  'profile',
  'advanced',
  'privacy',
] as const;
export type OverlayId = (typeof OVERLAY_IDS)[number];

interface HistoryState {
  readonly auraOverlays?: readonly OverlayId[];
}

export interface Overlays {
  readonly stack: readonly OverlayId[];
  readonly top: OverlayId | null;
  open(id: OverlayId): void;
  /** Close the top overlay (through history, as back would). */
  close(): void;
  /** Swap the top overlay for another (the menu opening a screen): back skips the menu. */
  replace(id: OverlayId): void;
}

export const OverlayContext = createContext<Overlays | null>(null);

export function useOverlays(): Overlays {
  const overlays = useContext(OverlayContext);
  if (!overlays) throw new Error('Overlays are used inside OverlayContext.');
  return overlays;
}

const isOverlayId = (value: unknown): value is OverlayId =>
  (OVERLAY_IDS as readonly unknown[]).includes(value);

function stackFrom(state: unknown): readonly OverlayId[] {
  const stack = (state as HistoryState | null)?.auraOverlays;
  return Array.isArray(stack) ? stack.filter(isOverlayId) : [];
}

const addressFor = (stack: readonly OverlayId[]) => {
  const { pathname, search } = window.location;
  const top = stack.at(-1);
  return `${pathname}${search}${top ? `#${top}` : ''}`;
};

/** The overlay stack, kept in step with history. For the App root. */
export function useOverlayStack(): Overlays {
  // AURA always opens on the Listening view: an address or history entry left with an overlay
  // in it (a reload, a restored tab) is cleared, so back can never leave from a stale sheet.
  const [stack, setStack] = useState<readonly OverlayId[]>([]);

  useEffect(() => {
    if (stackFrom(window.history.state).length > 0 || window.location.hash) {
      const state: HistoryState = { ...(window.history.state as object | null), auraOverlays: [] };
      window.history.replaceState(state, '', addressFor([]));
    }
    const onPopState = (event: PopStateEvent) => setStack(stackFrom(event.state));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const open = useCallback(
    (id: OverlayId) => {
      if (stack.at(-1) === id) return;
      const next = [...stack.filter((each) => each !== id), id];
      const state: HistoryState = {
        ...(window.history.state as object | null),
        auraOverlays: next,
      };
      window.history.pushState(state, '', addressFor(next));
      setStack(next);
    },
    [stack],
  );

  const close = useCallback(() => {
    if (stack.length === 0) return;
    // History holds the stack: going back restores the one beneath (popstate sets it).
    if (stackFrom(window.history.state).length > 0) {
      window.history.back();
    } else {
      setStack(stack.slice(0, -1));
    }
  }, [stack]);

  const replace = useCallback(
    (id: OverlayId) => {
      if (stack.length === 0 || stackFrom(window.history.state).length === 0) {
        open(id);
        return;
      }
      const next = [...stack.slice(0, -1).filter((each) => each !== id), id];
      const state: HistoryState = {
        ...(window.history.state as object | null),
        auraOverlays: next,
      };
      window.history.replaceState(state, '', addressFor(next));
      setStack(next);
    },
    [stack, open],
  );

  return useMemo(
    () => ({ stack, top: stack.at(-1) ?? null, open, close, replace }),
    [stack, open, close, replace],
  );
}

export interface Playback {
  readonly sounding: boolean;
  readonly starting: boolean;
  toggle(): void;
}

/** Play/pause for anything over the Listening view, so sound can be stopped from anywhere. */
export const PlaybackContext = createContext<Playback | null>(null);
