/**
 * Render harness (test-support code): the shared plumbing every engine test uses to render
 * on an `OfflineAudioContext` faster than real time and to act at exact render times.
 */

/** Every test render uses this rate. */
export const SAMPLE_RATE = 48_000;

/** Offline rendering advances, and `suspend` stops, in blocks of this many frames. */
export const RENDER_QUANTUM = 128;

/** A stereo offline context long enough for `seconds` of audio. */
export function offlineContext(seconds: number): OfflineAudioContext {
  return new OfflineAudioContext({
    numberOfChannels: 2,
    length: Math.round(SAMPLE_RATE * seconds),
    sampleRate: SAMPLE_RATE,
  });
}

/** `seconds` rounded up to a render-quantum boundary, where `context.suspend` actually stops. */
export function onQuantum(seconds: number): number {
  return (Math.ceil((seconds * SAMPLE_RATE) / RENDER_QUANTUM) * RENDER_QUANTUM) / SAMPLE_RATE;
}

/**
 * Run `action` at `seconds` into the offline render (rounded up to a quantum boundary; use
 * `onQuantum` when the exact time matters), then let the render continue.
 */
export function at(context: OfflineAudioContext, seconds: number, action: () => void): void {
  void context.suspend(seconds).then(() => {
    try {
      action();
    } finally {
      void context.resume();
    }
  });
}
