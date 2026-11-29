/**
 * The listening session in the UI (ticket 06): it follows actual playback. It opens when sound
 * starts (with the Mode's bias applied), is checkpointed every 30 seconds and when the page is
 * hidden so a killed page still records its real length, and ends on stop, at the sleep timer's end, or when the page goes
 * away. A session long enough to have an opinion about offers a rating afterwards.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { SHORT_SESSION_MS, type SessionEndReason } from '../../personalisation/index.ts';
import { useServices } from '../services.ts';

/**
 * How often a playing session is checkpointed (it confirms it is still playing), so a page the
 * system kills is recovered with at most this much listening missing, never extra.
 */
export const CHECKPOINT_MS = 30_000;

export interface EndedSession {
  readonly id: string;
  /** Listening time, ms (pauses within the grace not counted). */
  readonly durationMs: number;
}

/**
 * A pause followed by play within this long continues the same session (refinement, handoff 8,
 * ticket 10): the timer carries on from where it was, and a quick pause never ends a session
 * (which would also have counted a short session against the sound).
 */
export const PAUSE_GRACE_MS = 60_000;

/** The engine's own timer ends on the audio clock; the wall-clock deadline may differ slightly. */
const SLEEP_DEADLINE_SLACK_MS = 10_000;

/** Listening time so far: `ms` banked, plus the time since `since` while playing. */
export interface Listened {
  readonly ms: number;
  /** When the current stretch of playing began (services' clock), or null while paused. */
  readonly since: number | null;
}

export interface ListeningSession {
  /** The open session's listening time, or null when none is open. */
  readonly listened: Listened | null;
  /** A session that just ended and is long enough to rate, until dismissed. */
  readonly ended: EndedSession | null;
  dismissEnded(): void;
  /** Call before asking the engine to stop: the ending is then the listener's. */
  stopping(): void;
}

interface SessionView {
  readonly listened: Listened | null;
  readonly ended: EndedSession | null;
}

/** The session's visible state, changed from effects and promises, read by React. */
function createSessionView() {
  let view: SessionView = { listened: null, ended: null };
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
  const { audio, personalisation, now, storage, sessionGraceMs = PAUSE_GRACE_MS } = useServices();
  const [store] = useState(createSessionView);
  const { listened, ended } = useSyncExternalStore(store.subscribe, store.get);
  /** The listener asked to stop: anything else ending playback was the sleep timer. */
  const requested = useRef(false);
  /** The open session: when it began, listening time banked, and the current stretch. */
  const open = useRef<{ startedAt: number; ms: number; since: number | null } | null>(null);
  /** A pause waiting out its grace before the session ends. */
  const grace = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** End the open session now, as `reason`, recording its listening time. */
  const finish = useCallback(
    (reason: SessionEndReason, endedAt?: number) => {
      const session = open.current;
      if (!session) return;
      if (grace.current) clearTimeout(grace.current);
      grace.current = null;
      open.current = null;
      store.set({ listened: null });
      const listenedMs = session.ms;
      const at = endedAt ?? session.startedAt + listenedMs;
      const snapshot = audio.getState().engine ?? undefined;
      void personalisation.endSession(reason, snapshot, at).then((id) => {
        // A few seconds' listening has nothing to rate; never ask about those.
        if (id && listenedMs >= SHORT_SESSION_MS)
          store.set({ ended: { id, durationMs: listenedMs } });
        // A first session kept: a meaningful moment to ask the browser to keep the data.
        if (id) void storage.requestPersistence();
      });
    },
    [audio, personalisation, store, storage],
  );

  useEffect(() => {
    const session = open.current;
    if (playing) {
      if (session && grace.current) {
        // Back within the grace: the same session carries on.
        clearTimeout(grace.current);
        grace.current = null;
        session.since = now();
        requested.current = false;
        store.set({ listened: { ms: session.ms, since: session.since } });
        return;
      }
      if (session || personalisation.sessionId() !== null) return;
      const engine = audio.getState().engine;
      const at = now();
      open.current = { startedAt: at, ms: 0, since: at };
      requested.current = false;
      store.set({ listened: { ms: 0, since: at }, ended: null });
      void personalisation
        .startSession(engine?.mode ?? 'deep-focus', engine?.preset ?? null)
        .then((bias) => audio.setPreferenceBias(bias));
      return;
    }
    if (!session || session.since === null) return;
    session.ms += now() - session.since;
    session.since = null;
    store.set({ listened: { ms: session.ms, since: null } });
    // The system cutting the sound says nothing about the soundscape: it never counts.
    const state = audio.getState();
    if (state.playback === 'interrupted') {
      finish('interruption');
    } else if (!requested.current) {
      // Stopped without the listener: the sleep timer if one has run out (ending at its
      // deadline, even if the page was frozen past it); otherwise something else stopped it
      // (a device change, another tab), which says nothing about the sound either.
      const deadline = state.sleepDeadline;
      if (deadline !== null && now() >= deadline - SLEEP_DEADLINE_SLACK_MS) {
        finish('sleep-timer', deadline);
      } else {
        finish('interruption');
      }
    } else if (sessionGraceMs <= 0) {
      finish('user-stop');
    } else {
      grace.current = setTimeout(() => finish('user-stop'), sessionGraceMs);
    }
  }, [playing, audio, personalisation, now, store, finish, sessionGraceMs]);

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
      // A pause waiting out its grace ends as the listener's stop; otherwise it's unexpected.
      if (grace.current) {
        finish('user-stop');
        return;
      }
      void personalisation.endSession('unexpected', audio.getState().engine ?? undefined);
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [audio, personalisation, finish]);

  return {
    listened,
    ended,
    dismissEnded: () => store.set({ ended: null }),
    stopping: () => {
      requested.current = true;
    },
  };
}
