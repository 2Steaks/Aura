/**
 * The chunked player for a rendered Coloured noise bed (ADR 0031). It fetches and decodes the
 * bed's 30 s chunks ahead, plays their cores back to back under the Layer's fade envelope, and
 * loops the bed with a short crossfade at the seam. Memory holds at most the chunk playing and
 * the one being prepared; the bed is never decoded whole.
 *
 * The app hands in the decoded first chunk (`first`) so a phone can start at once; every other
 * chunk comes through the injected fetch. A failure reports through `onError` and the caller
 * crossfades back to live synthesis.
 */
import type { ControlClock } from '../clock/control-clock.ts';
import type { BedChunk, NoiseBed } from './beds.ts';

export type BedFetch = (url: string) => Promise<ArrayBuffer>;

/** What the app hands the engine: the bed's metadata, its first decoded chunk, and the fetch. */
export interface NoiseBedBank {
  readonly bed: NoiseBed;
  readonly first: AudioBuffer;
  readonly fetch: BedFetch;
}

/** The player's small observable state, for tests and the developer view. */
export interface NoiseBedState {
  readonly playing: boolean;
  /** The chunk scheduled next. */
  readonly chunk: number | null;
  /** Decoded chunks or decodes in flight (the first and at most one ahead). */
  readonly held: number;
}

export interface NoiseBedPlayer {
  /** Begin at `when`, from the bed's start (the first chunk is already decoded). */
  start(when: number): void;
  /** Stop every source at `when` (the caller fades it out). */
  stop(when: number): void;
  dispose(): void;
  state(): NoiseBedState;
}

/** How far ahead the next chunk is prepared and scheduled. */
const AHEAD_SECONDS = 60;
/** A chunk join: a fade this long at each core's edges. */
const JOIN_FADE_SECONDS = 0.005;
/** The loop seam: the first chunk starts this early and crossfades with the last. */
const LOOP_CROSSFADE_SECONDS = 0.5;

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly gain: GainNode;
}

/** The delay a decoder may leave in an MP3 chunk; skipped when the decoded length shows it. */
function delayFrames(chunk: BedChunk, decoded: AudioBuffer, rate: number, delay: number): number {
  const expected = ((chunk.end_frame - chunk.start_frame) / rate) * decoded.sampleRate;
  return delay > 0 && decoded.length >= expected + (delay / rate) * decoded.sampleRate - 1
    ? delay
    : 0;
}

export function createNoiseBedPlayer(
  context: BaseAudioContext,
  clock: ControlClock,
  destination: AudioNode,
  bank: NoiseBedBank,
  onError: (error: unknown) => void,
): NoiseBedPlayer {
  const { bed } = bank;
  const rate = bed.sample_rate;
  const chunks = bed.chunks;
  const count = chunks.length;
  const cores = chunks.map((chunk) => (chunk.core_end_frame - chunk.core_start_frame) / rate);
  const gain = new GainNode(context, { gain: 1 });
  gain.connect(destination);
  const loaded = new Map<number, Promise<AudioBuffer>>([[0, Promise.resolve(bank.first)]]);
  const voices = new Set<Voice>();
  let playing = false;
  let disposed = false;
  /** The next chunk to schedule, its context start, and whether it is the very first. */
  let nextIndex = 0;
  let nextStart = 0;
  let first = true;
  /** A chunk's fetch/decode is in flight; later clock ticks must not schedule it twice. */
  let preparing = false;

  function bufferFor(index: number): Promise<AudioBuffer> {
    const known = loaded.get(index);
    if (known) return known;
    const chunk = chunks[index];
    if (!chunk) return Promise.reject(new Error(`bed ${bed.preset}: no chunk ${index}`));
    const load = bank
      .fetch(chunk.url)
      .then((bytes) => context.decodeAudioData(bytes))
      .catch((error: unknown) => {
        loaded.delete(index);
        onError(error);
        throw error;
      });
    loaded.set(index, load);
    return load;
  }

  /** Seconds into the decoded chunk at which its core starts. */
  function coreOffset(chunk: BedChunk, buffer: AudioBuffer): number {
    return (
      (chunk.core_start_frame - chunk.start_frame) / rate +
      delayFrames(chunk, buffer, rate, bed.encoder_delay_frames) / rate
    );
  }

  function play(
    index: number,
    buffer: AudioBuffer,
    at: number,
    skipSeconds: number,
    seconds: number,
    fadeIn: number,
    fadeOut: number,
  ): void {
    const chunk = chunks[index];
    if (!chunk) return;
    const voiceGain = new GainNode(context, { gain: 0 });
    const source = new AudioBufferSourceNode(context, { buffer });
    const end = at + seconds;
    const inEnd = Math.min(end, at + Math.max(fadeIn, JOIN_FADE_SECONDS));
    voiceGain.gain.setValueAtTime(0, at);
    voiceGain.gain.linearRampToValueAtTime(1, inEnd);
    if (fadeOut > 0) {
      const outStart = Math.max(inEnd, end - fadeOut);
      voiceGain.gain.setValueAtTime(1, outStart);
      voiceGain.gain.linearRampToValueAtTime(0, end);
    }
    source.connect(voiceGain).connect(gain);
    source.start(at, coreOffset(chunk, buffer) + skipSeconds, seconds);
    const voice: Voice = { source, gain: voiceGain };
    voices.add(voice);
    source.onended = () => {
      voiceGain.disconnect();
      voices.delete(voice);
      if (index !== 0) loaded.delete(index);
    };
  }

  /**
   * Schedule the next chunk when its start is within the look-ahead, then the one after, until
   * the horizon is covered. The clock calls this every 2 s; offline it waits for the decodes.
   */
  function schedule(): Promise<unknown> | undefined {
    if (!playing || disposed || preparing) return undefined;
    const now = context.currentTime;
    if (nextStart > now + AHEAD_SECONDS) return undefined;
    const index = nextIndex;
    const core = cores[index] ?? 0;
    const boundary = nextStart;
    const wrap = index === 0 && !first;
    const plannedStart = wrap ? boundary - LOOP_CROSSFADE_SECONDS : boundary;
    const duration = core + (wrap ? LOOP_CROSSFADE_SECONDS : 0);
    const at = Math.max(plannedStart, now);
    const skip = at - plannedStart;
    const seconds = duration - skip;
    if (seconds <= 0) {
      nextStart = boundary + core;
      nextIndex = (index + 1) % count;
      first = false;
      return schedule();
    }
    const fadeIn = wrap ? LOOP_CROSSFADE_SECONDS : JOIN_FADE_SECONDS;
    const fadeOut = index === count - 1 ? LOOP_CROSSFADE_SECONDS : JOIN_FADE_SECONDS;
    first = false;
    preparing = true;
    return bufferFor(index).then(
      (buffer) => {
        preparing = false;
        if (!playing || disposed) return;
        play(index, buffer, at, Math.max(0, skip), seconds, fadeIn, fadeOut);
        nextStart = boundary + core;
        nextIndex = (index + 1) % count;
        return schedule();
      },
      () => {
        preparing = false;
        // onError already reported; the caller crossfades back to live.
      },
    );
  }

  // Keep the next chunk ready; no-op while stopped or disposed. A Bloom releases its player
  // when it falls silent, so this detaches instead of staying on the clock for the session.
  const detach = clock.every(schedule);

  return {
    start(when) {
      if (playing || disposed) return;
      playing = true;
      first = true;
      nextIndex = 0;
      nextStart = when;
      void schedule();
    },
    stop(when) {
      if (!playing) return;
      playing = false;
      const at = Math.max(context.currentTime, when);
      for (const voice of voices.values()) voice.source.stop(at);
    },
    dispose() {
      if (disposed) return;
      playing = false;
      disposed = true;
      detach();
      loaded.clear();
      for (const voice of voices.values()) voice.source.stop(context.currentTime);
      gain.disconnect();
    },
    state() {
      return { playing, chunk: playing ? nextIndex : null, held: loaded.size };
    },
  };
}
