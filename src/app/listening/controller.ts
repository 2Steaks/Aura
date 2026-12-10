/**
 * The listening controller (architecture review): the product rules for what plays and how a
 * session is recorded, outside React. It owns the chosen category and Soundscape, the initial
 * open, the follow-a-stored-change rule, the start restore, and the session's lifetime
 * (grace, checkpoints, page-hide ending, sleep deadline). The view subscribes and renders; it
 * keeps only presentation state and the engine/problem it reads from the host.
 *
 * Plain TypeScript on purpose: the tricky sequencing is testable without rendering the app.
 * The controller is constructed once and `start`/`dispose` are restartable, so React's
 * StrictMode double-effect is harmless.
 */
import type { EngineSnapshot, ModeId } from '../../engine/index.ts';
import { SHORT_SESSION_MS, type SessionEndReason } from '../../personalisation/index.ts';
import { restoreRemembered } from '../control-state.ts';
import type { PlaybackState } from '../engine-host.ts';
import { suggestedName } from '../favourites/names.ts';
import type { AppServices } from '../services.ts';

/** How often a playing session is checkpointed (the page may be killed without a last write). */
export const CHECKPOINT_MS = 30_000;

/**
 * A pause followed by play within this long continues the same session: the timer carries on,
 * and a quick pause never ends a session (which would also count a short session against it).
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

/** A session that just ended and is long enough to rate. */
export interface EndedSession {
  readonly id: string;
  /** Listening time, ms (pauses within the grace not counted). */
  readonly durationMs: number;
}

/** What the view renders from: the category, what is chosen there, and the session. */
export interface ListeningControllerState {
  readonly mode: ModeId;
  readonly preset: string | null;
  readonly sounding: boolean;
  readonly starting: boolean;
  readonly playback: PlaybackState;
  readonly listened: Listened | null;
  readonly ended: EndedSession | null;
}

export interface ListeningController {
  getState(): ListeningControllerState;
  subscribe(listener: () => void): () => void;
  /** Perform the initial open and start following the settings and the host. */
  start(): void;
  /** Play or pause (the listener's toggle). */
  toggle(): void;
  /** Show a category: its chosen Soundscape takes over, or the sound fades where none is. */
  selectCategory(mode: ModeId): void;
  /** Choose and load a Soundscape in a category (cross-fading if playing), and remember it. */
  selectSoundscape(mode: ModeId, preset: string): void;
  /** Play a Soundscape: choose/load it, then start if not already playing. */
  playSoundscape(mode: ModeId, preset: string): void;
  /** Save what is playing as a favourite; resolves the name, or null when nothing plays. */
  saveFavourite(): Promise<string | null>;
  /** Rate the session that just ended, and dismiss the prompt. */
  rateEnded(liked: boolean): void;
  dismissEnded(): void;
  dispose(): void;
}

/** The browser's timers and page signals, behind one interface so a test can script them. */
export interface ListeningEnvironment {
  setTimeout(handler: () => void, ms: number): ReturnType<typeof setTimeout>;
  clearTimeout(handle: ReturnType<typeof setTimeout>): void;
  setInterval(handler: () => void, ms: number): ReturnType<typeof setInterval>;
  clearInterval(handle: ReturnType<typeof setInterval>): void;
  visibilityHidden(): boolean;
  onVisibilityChange(listener: () => void): () => void;
  onPageHide(listener: () => void): () => void;
}

export const browserListeningEnvironment: ListeningEnvironment = {
  setTimeout: (handler, ms) => setTimeout(handler, ms),
  clearTimeout: (handle) => clearTimeout(handle),
  setInterval: (handler, ms) => setInterval(handler, ms),
  clearInterval: (handle) => clearInterval(handle),
  visibilityHidden: () => document.visibilityState === 'hidden',
  onVisibilityChange(listener) {
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  },
  onPageHide(listener) {
    window.addEventListener('pagehide', listener);
    return () => window.removeEventListener('pagehide', listener);
  },
};

/** The listener's advanced overrides, for a favourite to keep (none: undefined). */
function overridesOf(engine: EngineSnapshot) {
  const { layerLevels, parameters } = engine.overrides;
  return Object.keys(layerLevels).length + Object.keys(parameters).length > 0
    ? engine.overrides
    : undefined;
}

export function createListeningController(
  { audio, personalisation, settings, catalogue, storage, now, sessionGraceMs }: AppServices,
  environment: ListeningEnvironment = browserListeningEnvironment,
): ListeningController {
  const graceMs = sessionGraceMs ?? PAUSE_GRACE_MS;
  const listeners = new Set<() => void>();
  const unsubscribes: (() => void)[] = [];
  let started = false;
  let disposed = false;

  /** The open session: when it began, listening time banked, and the current stretch. */
  let open: { startedAt: number; ms: number; since: number | null } | null = null;
  /** A pause waiting out its grace before the session ends. */
  let grace: ReturnType<typeof setTimeout> | null = null;
  /** The listener asked to stop: anything else ending playback was not theirs. */
  let requested = false;
  /** The session just ended, until rated or dismissed. */
  let ended: EndedSession | null = null;
  /** The current playback's checkpoints and visibility listener, when playing. */
  let checkpointing: (() => void) | null = null;
  /** The engine identity the start restore last ran for (preset|seed), or undefined. */
  let restoredFor: string | null | undefined = undefined;

  const chosen = () => {
    const saved = settings.load();
    const mode = saved.mode;
    return { mode, preset: catalogue.chosen(mode, saved.soundscapes[mode])?.id ?? null };
  };
  const engineKey = (engine: EngineSnapshot | null) =>
    engine ? `${engine.preset ?? ''}|${engine.seed}` : null;

  function snapshot(): ListeningControllerState {
    const { mode, preset } = chosen();
    const host = audio.getState();
    return {
      mode,
      preset,
      sounding: host.playback === 'playing' || host.playback === 'starting',
      starting: host.starting,
      playback: host.playback,
      listened: open ? { ms: open.ms, since: open.since } : null,
      ended,
    };
  }

  let state: ListeningControllerState = snapshot();

  /** The host polls a few times a second; only a visible change may re-render the screen. */
  const sameState = (a: ListeningControllerState, b: ListeningControllerState) =>
    a.mode === b.mode &&
    a.preset === b.preset &&
    a.sounding === b.sounding &&
    a.starting === b.starting &&
    a.playback === b.playback &&
    a.listened?.ms === b.listened?.ms &&
    a.listened?.since === b.listened?.since &&
    a.ended?.id === b.ended?.id;

  function publish(): void {
    if (disposed) return;
    const next = snapshot();
    if (sameState(next, state)) return;
    state = next;
    for (const listener of listeners) listener();
  }

  /** End the open session now, as `reason`, recording its listening time. */
  function finish(reason: SessionEndReason, endedAt?: number): void {
    const session = open;
    if (!session) return;
    if (grace !== null) {
      environment.clearTimeout(grace);
      grace = null;
    }
    open = null;
    stopCheckpoints();
    publish();
    const listenedMs = session.ms;
    const at = endedAt ?? session.startedAt + listenedMs;
    const snapshotOfEngine = audio.getState().engine ?? undefined;
    void personalisation.session.end(reason, snapshotOfEngine, at).then(
      (id) => {
        if (disposed) return;
        // A few seconds' listening has nothing to rate; never ask about those.
        if (id && listenedMs >= SHORT_SESSION_MS) {
          ended = { id, durationMs: listenedMs };
          publish();
        }
        // A first session kept: a meaningful moment to ask the browser to keep the data.
        if (id) void storage.requestPersistence();
      },
      (error: unknown) => storage.report(error),
    );
  }

  function startCheckpoints(): void {
    if (checkpointing) return;
    const checkpoint = () => {
      void personalisation.session.touch().catch((error: unknown) => storage.report(error));
    };
    const interval = environment.setInterval(checkpoint, CHECKPOINT_MS);
    const stopVisibility = environment.onVisibilityChange(() => {
      if (environment.visibilityHidden()) checkpoint();
    });
    checkpointing = () => {
      environment.clearInterval(interval);
      stopVisibility();
    };
  }

  function stopCheckpoints(): void {
    checkpointing?.();
    checkpointing = null;
  }

  /** Follow actual playback: open, bank, continue within the grace, or finish. */
  function followPlaying(playing: boolean): void {
    if (playing) {
      if (open && grace !== null) {
        // Back within the grace: the same session carries on.
        environment.clearTimeout(grace);
        grace = null;
        open.since = now();
        requested = false;
        publish();
        return;
      }
      if (open || personalisation.session.id() !== null) {
        // Already open (a remount while playing): keep its checkpoints going.
        startCheckpoints();
        return;
      }
      const engine = audio.getState().engine;
      const at = now();
      open = { startedAt: at, ms: 0, since: at };
      requested = false;
      publish();
      void personalisation.session
        .start(engine?.mode ?? 'deep-focus', engine?.preset ?? null)
        .then((bias) => audio.setPreferenceBias(bias));
      startCheckpoints();
      return;
    }
    if (!open || open.since === null) return;
    open.ms += now() - open.since;
    open.since = null;
    stopCheckpoints();
    publish();
    const host = audio.getState();
    if (host.playback === 'interrupted') {
      finish('interruption');
    } else if (!requested) {
      // Stopped without the listener: the sleep timer if one has run out (ending at its
      // deadline, even if the page was frozen past it); otherwise something else stopped it
      // (a device change, another tab), which says nothing about the sound either.
      const deadline = host.sleepDeadline;
      if (deadline !== null && now() >= deadline - SLEEP_DEADLINE_SLACK_MS) {
        finish('sleep-timer', deadline);
      } else {
        finish('interruption');
      }
    } else if (graceMs <= 0) {
      finish('user-stop');
    } else {
      grace = environment.setTimeout(() => {
        grace = null;
        finish('user-stop');
      }, graceMs);
    }
  }

  function onAudio(): void {
    const host = audio.getState();
    const key = engineKey(host.engine);
    if (key !== restoredFor) {
      restoredFor = key;
      if (host.engine) {
        const { mode, preset } = chosen();
        restoreRemembered(
          audio,
          settings,
          mode,
          catalogue.playing(host.engine, mode, preset),
          'start',
        );
      }
    }
    followPlaying(host.engine?.playing ?? false);
    publish();
  }

  function onSettings(): void {
    const { mode, preset } = chosen();
    const engine = audio.getState().engine;
    // The stored Mode changed from elsewhere (an import): a running engine follows it onto its
    // chosen Soundscape; with none chosen there, it is left alone.
    if (engine && engine.mode !== mode && preset !== null) {
      audio.setMode(mode, preset);
      restoreRemembered(audio, settings, mode, catalogue.byId(preset), 'mode');
    }
    publish();
  }

  function onPageHide(): void {
    if (personalisation.session.id() === null) return;
    // A pause waiting out its grace ends as the listener's stop; otherwise it's unexpected.
    if (grace !== null) {
      finish('user-stop');
      return;
    }
    void personalisation.session
      .end('unexpected', audio.getState().engine ?? undefined)
      .catch((error: unknown) => storage.report(error));
  }

  /** Open in the Mode the listener last chose, with its remembered controls and the volume. */
  function openInitial(): void {
    if (audio.getState().engine) return;
    const initial = settings.load();
    const opening = catalogue.chosen(initial.mode, initial.soundscapes[initial.mode])?.id ?? null;
    if (opening) audio.setMode(initial.mode, opening);
    else audio.setMode(initial.mode);
    restoreRemembered(
      audio,
      settings,
      initial.mode,
      opening ? catalogue.byId(opening) : catalogue.flagship(initial.mode),
      'mode',
    );
    audio.setVolume(initial.volume);
  }

  function selectSoundscape(mode: ModeId, preset: string): void {
    const current = audio.getState().engine;
    if (!(current && current.mode === mode && current.preset === preset)) {
      // Playing: the engine cross-fades into the new Soundscape over its transition time.
      audio.setMode(mode, preset);
      restoreRemembered(audio, settings, mode, catalogue.byId(preset), 'mode');
      void personalisation.open().then((facade) => facade.recordModeSelected(mode));
      // The new Mode's own learned preference, gliding in with the transition.
      if (personalisation.session.id() !== null) {
        void personalisation.bias(mode).then((bias) => audio.setPreferenceBias(bias));
      }
    }
    const saved = settings.load();
    settings.save({ ...saved, mode, soundscapes: { ...saved.soundscapes, [mode]: preset } });
    publish();
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      if (started && !disposed) return;
      started = true;
      disposed = false;
      // A remount restores the controls again, as the view's own effect used to.
      restoredFor = undefined;
      openInitial();
      unsubscribes.push(
        settings.subscribe(onSettings),
        audio.subscribe(onAudio),
        environment.onPageHide(onPageHide),
      );
      // A host that already has an engine (a remount, a recovered context) is followed now.
      onAudio();
    },
    toggle() {
      if (state.sounding) {
        requested = true;
        audio.stop();
        return;
      }
      const { mode, preset } = chosen();
      if (!preset) return;
      selectSoundscape(mode, preset);
      audio.start();
    },
    selectCategory(mode) {
      if (mode === settings.load().mode) return;
      const saved = settings.load();
      const pick = catalogue.chosen(mode, saved.soundscapes[mode])?.id ?? null;
      if (pick) {
        selectSoundscape(mode, pick);
        return;
      }
      settings.save({ ...saved, mode });
      if (state.sounding) {
        requested = true;
        audio.stop();
      }
    },
    selectSoundscape,
    playSoundscape(mode, preset) {
      selectSoundscape(mode, preset);
      if (!audio.getState().engine?.playing) audio.start();
    },
    async saveFavourite() {
      const engine = audio.getState().engine;
      if (!engine) return null;
      const name = suggestedName(engine.mode, now());
      const overrides = overridesOf(engine);
      try {
        await personalisation.addFavourite(engine, overrides ? { name, overrides } : { name });
        // Something worth keeping: ask the browser to keep AURA's data.
        void storage.requestPersistence();
        return name;
      } catch (error) {
        storage.report(error);
        return null;
      }
    },
    rateEnded(liked) {
      if (!ended) return;
      const { id } = ended;
      ended = null;
      publish();
      void personalisation.session.rateSession(id, liked);
    },
    dismissEnded() {
      if (!ended) return;
      ended = null;
      publish();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const unsubscribe of unsubscribes.splice(0)) unsubscribe();
      if (grace !== null) {
        environment.clearTimeout(grace);
        grace = null;
      }
      stopCheckpoints();
      listeners.clear();
    },
  };
}
