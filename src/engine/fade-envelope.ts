/**
 * Start/stop fade envelope: a gain stage whose level is always known from its own schedule,
 * so a fade can begin at any moment, even part-way through another fade, without reading
 * `AudioParam.value` mid-automation (unreliable; see architecture §5.3).
 */

/** Start fades in over this long: slow enough to feel like the room filling. */
export const FADE_IN_SECONDS = 3.5;

/** Stop reaches true silence (exactly 0) this long after it is called. */
export const FADE_OUT_SECONDS = 2.5;

/**
 * The fade-out is an exponential decay (constant dB per second, like a natural decay) that
 * reaches −43 dB (e^−5) relative to its starting level, then a short linear tail to exactly
 * zero, since an exponential approach never arrives.
 */
const FADE_OUT_TAIL_SECONDS = 0.3;
const FADE_OUT_TIME_CONSTANTS = 5;

export interface FadeEnvelope {
  readonly node: GainNode;
  /**
   * Ramp linearly to full level from whatever level it is at `when` (default now): from
   * silence on a first start, from part-way down when it reverses a fade-out. The rate is
   * always that of a full fade-in, so a reversal takes proportionally less time.
   */
  fadeIn(when?: number): void;
  /** Fade from the current level to exactly 0. Returns the context time at which it is 0. */
  fadeOut(seconds?: number): number;
  /** The envelope's level (0–1) at `time` (default now), computed from its own schedule. */
  level(time?: number): number;
}

export function createFadeEnvelope(context: BaseAudioContext): FadeEnvelope {
  const node = new GainNode(context, { gain: 0 });
  const gain = node.gain;
  // The schedule, kept here so the level at any time can be computed rather than read.
  let levelAt: (time: number) => number = () => 0;

  return {
    node,
    fadeIn(when = context.currentTime) {
      const from = Math.max(when, context.currentTime);
      const start = levelAt(from);
      const endsAt = from + FADE_IN_SECONDS * (1 - start);
      gain.cancelScheduledValues(from);
      gain.setValueAtTime(start, from);
      gain.linearRampToValueAtTime(1, endsAt);
      levelAt = (time) => (time < from ? 0 : Math.min(1, start + (time - from) / FADE_IN_SECONDS));
    },
    fadeOut(seconds = FADE_OUT_SECONDS) {
      const from = context.currentTime;
      const start = levelAt(from);
      const tail = Math.min(FADE_OUT_TAIL_SECONDS, seconds / 2);
      const tailFrom = from + seconds - tail;
      const timeConstant = (seconds - tail) / FADE_OUT_TIME_CONSTANTS;
      const tailStart = start * Math.exp(-FADE_OUT_TIME_CONSTANTS);
      const endsAt = from + seconds;

      gain.cancelScheduledValues(from);
      gain.setValueAtTime(start, from);
      gain.setTargetAtTime(0, from, timeConstant);
      gain.setValueAtTime(tailStart, tailFrom);
      gain.linearRampToValueAtTime(0, endsAt);
      levelAt = (time) => {
        if (time >= endsAt) return 0;
        if (time >= tailFrom) return (tailStart * (endsAt - time)) / tail;
        return start * Math.exp(-(Math.max(0, time - from) / timeConstant));
      };
      return endsAt;
    },
    level(time = context.currentTime) {
      return levelAt(time);
    },
  };
}
