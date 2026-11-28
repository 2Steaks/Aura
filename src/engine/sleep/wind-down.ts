/**
 * Sleep timer and wind-down (sound design, handoff 3, ticket 11): playback ends on its own
 * without waking anyone.
 *
 * A timer runs on the audio clock. Its last stretch is the wind-down: 20% of the timer,
 * clamped to 2–5 minutes (never longer than the timer itself). Over it, one progress value
 * goes from 0 to 1, and everything follows it together: the level falls linearly in dB to the
 * floor, the high-cut lowers towards 1.5 kHz and modulation slows to 40% of its rate. At 1 the
 * engine stops. Cancelling or extending sends progress back towards 0 at a limited rate, so
 * the wind-down reverses from wherever it is and never jumps.
 *
 * This module is the decisions only; the engine applies the targets on each control tick.
 * See docs/modes/sleep.md (Sleep timer, Wind-down).
 */
import type { Soundscape } from '../soundscape/soundscape.ts';

/** The wind-down's share of the timer, and its clamp (seconds). */
export const WIND_DOWN_SHARE = 0.2;
export const MIN_WIND_DOWN_SECONDS = 120;
export const MAX_WIND_DOWN_SECONDS = 300;
/** Level at the end of the wind-down, just before the stop makes it exact silence (dB). */
export const WIND_DOWN_FLOOR_DB = -60;
/** High-cut the wind-down closes towards (Hz); a Soundscape already darker keeps its own. */
export const WIND_DOWN_HIGH_CUT_HZ = 1500;
/** Share of the modulation rate left at the end of the wind-down. */
export const WIND_DOWN_RATE_SCALE = 0.4;
/**
 * A cancelled or extended wind-down recovers from its very end to full in this long (seconds):
 * 60 dB over 80 s, a rise of 0.75 dB a second, so getting the sound back never surges. From
 * halfway it takes 40 s.
 */
export const RECOVERY_SECONDS = 80;

/**
 * How long the wind-down of a timer of `timerSeconds` lasts: 20% of it, or the listener's
 * `chosen` length (handoff 5), either clamped to 2–5 minutes and never longer than the timer.
 */
export function windDownSeconds(timerSeconds: number, chosen?: number): number {
  const wanted =
    chosen !== undefined && Number.isFinite(chosen) ? chosen : timerSeconds * WIND_DOWN_SHARE;
  const share = Math.min(MAX_WIND_DOWN_SECONDS, Math.max(MIN_WIND_DOWN_SECONDS, wanted));
  return Math.max(0, Math.min(timerSeconds, share));
}

/**
 * The Soundscape as the wind-down hears it: the high-cut and modulation rate at `progress`.
 * At 0 it is `soundscape` itself, so identity checks downstream still hold.
 */
export function windDownSoundscape(soundscape: Soundscape, progress: number): Soundscape {
  if (!(progress > 0)) return soundscape;
  const { highCutHz, rateScale } = windDownTargets(progress, soundscape);
  return {
    ...soundscape,
    frequency: { ...soundscape.frequency, highCutHz },
    modulation: { ...soundscape.modulation, rateScale },
  };
}

/** What the engine applies for a given wind-down progress (0 none, 1 complete). */
export interface WindDownTargets {
  /** Linear gain on the whole mix. */
  readonly gain: number;
  /** The master guardrail's high-cut to follow, Hz. */
  readonly highCutHz: number;
  /** The modulation rate scale to follow. */
  readonly rateScale: number;
}

export function windDownTargets(progress: number, soundscape: Soundscape): WindDownTargets {
  const p = Math.min(1, Math.max(0, progress));
  const fromHz = soundscape.frequency.highCutHz;
  const toHz = Math.min(fromHz, WIND_DOWN_HIGH_CUT_HZ);
  return {
    gain: 10 ** ((WIND_DOWN_FLOOR_DB * p) / 20),
    // In the log domain, so the top end closes evenly in pitch.
    highCutHz: fromHz * (toHz / fromHz) ** p,
    rateScale: soundscape.modulation.rateScale * (1 - (1 - WIND_DOWN_RATE_SCALE) * p),
  };
}

/** The snapshot's view of the timer. */
export interface SleepTimerState {
  /** Context time playback ends. */
  readonly endsAt: number;
  /** Seconds until then, never negative. */
  readonly remaining: number;
  /** Context time the wind-down begins. */
  readonly windDownFrom: number;
  /** 0 before the wind-down, rising to 1 at the end; falls back after a cancel or extend. */
  readonly progress: number;
}

export interface SleepTimer {
  /**
   * Start (or restart) a timer ending `seconds` from `now`, winding down over `windDown`
   * seconds if given (see `windDownSeconds`). Non-positive values are ignored.
   */
  set(seconds: number, now: number, windDown?: number): void;
  /** Push the end back by `seconds`; with no timer running, start one. */
  extend(seconds: number, now: number): void;
  /** Stop the timer; a wind-down under way recovers smoothly. */
  cancel(): void;
  /** Forget the timer and any wind-down at once (nothing is sounding: a fresh start). */
  reset(): void;
  /**
   * Advance to `now` and return the progress to apply. Calls `onEnd` once when a wind-down
   * completes at its scheduled end.
   */
  tick(now: number): number;
  /** The running timer, or null. A cancelled wind-down's recovery shows in `tick`'s progress. */
  state(now: number): SleepTimerState | null;
}

export function createSleepTimer(onEnd: () => void): SleepTimer {
  let timer: { startedAt: number; endsAt: number; windDown?: number } | null = null;
  let progress = 0;
  let lastTick: number | null = null;

  const length = (t: { startedAt: number; endsAt: number; windDown?: number }) =>
    windDownSeconds(t.endsAt - t.startedAt, t.windDown);
  const target = (now: number) => {
    if (!timer) return 0;
    const seconds = length(timer);
    if (seconds <= 0) return now >= timer.endsAt ? 1 : 0;
    return Math.min(1, Math.max(0, (now - (timer.endsAt - seconds)) / seconds));
  };

  return {
    set(seconds, now, windDown) {
      if (!(seconds > 0)) return;
      timer =
        windDown === undefined
          ? { startedAt: now, endsAt: now + seconds }
          : { startedAt: now, endsAt: now + seconds, windDown };
    },
    extend(seconds, now) {
      if (!(seconds > 0)) return;
      if (!timer) timer = { startedAt: now, endsAt: now + seconds };
      else timer = { ...timer, endsAt: timer.endsAt + seconds };
    },
    cancel() {
      timer = null;
    },
    reset() {
      timer = null;
      progress = 0;
    },
    tick(now) {
      const dt = lastTick === null ? 0 : Math.max(0, now - lastTick);
      lastTick = now;
      const wanted = target(now);
      if (wanted >= progress) {
        // On schedule the target rises at 1/length per second; a newly set, shorter timer
        // can't jump the level down faster than twice that.
        const seconds = timer ? Math.max(1, length(timer)) : 1;
        progress = Math.min(wanted, progress + (dt * 2) / seconds);
      } else {
        progress = Math.max(wanted, progress - dt / RECOVERY_SECONDS);
      }
      if (timer && progress >= 1 && now >= timer.endsAt) {
        timer = null;
        onEnd();
      }
      return progress;
    },
    state(now) {
      if (!timer) return null;
      const seconds = length(timer);
      return {
        endsAt: timer.endsAt,
        remaining: Math.max(0, timer.endsAt - now),
        windDownFrom: timer.endsAt - seconds,
        progress,
      };
    },
  };
}
