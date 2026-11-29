/**
 * The listening session in the UI (ticket 06): it follows actual playback. It opens when sound
 * starts (with the Mode's bias applied), is checkpointed every 30 seconds and when the page is
 * hidden so a killed page still records its real length, and ends on stop, at the sleep timer's end, or when the page goes
 * away. A session long enough to have an opinion about offers a rating afterwards.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SHORT_SESSION_MS } from '../../personalisation/index.ts';
import { useServices } from '../services.ts';

/**
 * How often a playing session is checkpointed (it confirms it is still playing), so a page the
 * system kills is recovered with at most this much listening missing, never extra.
 */
export const CHECKPOINT_MS = 30_000;

export interface EndedSession {
  readonly id: string;
  readonly durationMs: number;
}

export interface ListeningSession {
  /** When the open session started (the services' clock), or null. */
  readonly startedAt: number | null;
  /** A session that just ended and is long enough to rate, until dismissed. */
  readonly ended: EndedSession | null;
  dismissEnded(): void;
  /** Call before asking the engine to stop: the ending is then the listener's. */
  stopping(): void;
}

interface SessionView {
  readonly startedAt: number | null;
  readonly ended: EndedSession | null;
}

/** The session's visible state, changed from effects and promises, read by React. */
function createSessionView() {
  let view: SessionView = { startedAt: null, ended: null };
  const listeners = new Set<() => void>();
  return {
    get: () => view,
    set(change: Partial<SessionView>) {
      view = { ...view, ...change };
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useListeningSession(playing: boolean): ListeningSession {
  const { audio, personalisation, now, storage } = useServices();
  const [store] = useState(createSessionView);
  const { startedAt, ended } = useSyncExternalStore(store.subscribe, store.get);
  /** The listener asked to stop: anything else ending playback was the sleep timer. */
  const requested = useRef(false);
  const opened = useRef<number | null>(null);

  useEffect(() => {
    if (playing && personalisation.sessionId() === null && opened.current === null) {
      const engine = audio.getState().engine;
      const at = now();
      opened.current = at;
      requested.current = false;
      store.set({ startedAt: at, ended: null });
      void personalisation
        .startSession(engine?.mode ?? 'deep-focus', engine?.preset ?? null)
        .then((bias) => audio.setPreferenceBias(bias));
    } else if (!playing && opened.current !== null) {
      const from = opened.current;
      opened.current = null;
      store.set({ startedAt: null });
      // The system cutting the sound says nothing about the soundscape: it never counts.
      const reason =
        audio.getState().playback === 'interrupted'
          ? 'interruption'
          : requested.current
            ? 'user-stop'
            : 'sleep-timer';
      const snapshot = audio.getState().engine ?? undefined;
      // A sleep timer that ran out while the page was frozen ended the session at its deadline.
      const deadline = audio.getState().sleepDeadline;
      const at = reason === 'sleep-timer' && deadline !== null ? deadline : undefined;
      void personalisation.endSession(reason, snapshot, at).then((id) => {
        const durationMs = (at ?? now()) - from;
        // A few seconds' listening has nothing to rate; never ask about those.
        if (id && durationMs >= SHORT_SESSION_MS) store.set({ ended: { id, durationMs } });
        // A first session kept: a meaningful moment to ask the browser to keep the data.
        if (id) void storage.requestPersistence();
      });
    }
  }, [playing, audio, personalisation, now, store]);

  // Checkpoints while playing, and whenever the page is hidden: a hidden page may be frozen or
  // discarded without another chance to write.
  useEffect(() => {
    if (!playing) return;
    const checkpoint = () => {
      personalisation.touchSession().catch((error: unknown) => storage.report(error));
    };
    const timer = setInterval(checkpoint, CHECKPOINT_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') checkpoint();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [playing, personalisation, storage]);

  // The page going away (tab closed, app swiped away): record the ending if the browser lets
  // the write finish; otherwise the last checkpoint gives the next start its real length.
  useEffect(() => {
    const onPageHide = () => {
      if (personalisation.sessionId() === null) return;
      void personalisation.endSession('unexpected', audio.getState().engine ?? undefined);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [audio, personalisation]);

  return {
    startedAt,
    ended,
    dismissEnded: () => store.set({ ended: null }),
    stopping: () => {
      requested.current = true;
    },
  };
}
