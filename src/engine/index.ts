import { createFadeEnvelope, FADE_OUT_SECONDS } from './fade-envelope.ts';
import { createMasterBus, DISPOSE_FADE_SECONDS, MASTER_BUS_LATENCY_SECONDS } from './master-bus.ts';

export { FADE_IN_SECONDS, FADE_OUT_SECONDS } from './fade-envelope.ts';

export interface EngineOptions {
  /** Live AudioContext in the app, OfflineAudioContext in tests. Always injected. */
  context: BaseAudioContext;
  /**
   * Test-only: linear gain applied in front of the master bus, so tests can drive it far
   * harder than any layer setting can (proving the safety limiter holds the ceiling).
   * Never set by the app. Defaults to 1.
   */
  testDrive?: number;
}

export interface Engine {
  /** Begin playback with a fade-in. No-op if already playing. */
  start(): void;
  /** Fade out to silence, then release the sound sources. No-op if not playing. */
  stop(): void;
  /**
   * Silence everything within a few tens of milliseconds (a ramp, never a hard cut) and
   * release every node. Afterwards every call, including dispose, is a no-op. Does not
   * close the context, which the engine did not create.
   */
  dispose(): void;
}

interface Voice {
  /** Fade to silence and then stop. Returns the context time at which it is silent. */
  release(fadeSeconds?: number): number;
}

/**
 * One sound source with its own fade envelope. Each start gets a fresh voice, so a voice
 * that is still fading out finishes its own envelope while the next one fades in. Neither
 * is ever cut off at a non-zero level.
 */
function startVoice(context: BaseAudioContext, destination: AudioNode): Voice {
  const envelope = createFadeEnvelope(context);
  const tone = new OscillatorNode(context, { type: 'sine', frequency: 220 });
  tone.connect(envelope.node).connect(destination);
  tone.start(context.currentTime);
  envelope.fadeIn();

  tone.onended = () => {
    tone.disconnect();
    envelope.node.disconnect();
  };

  return {
    release(fadeSeconds) {
      const silentAt = envelope.fadeOut(fadeSeconds);
      tone.stop(silentAt);
      return silentAt;
    },
  };
}

export function createEngine({ context, testDrive = 1 }: EngineOptions): Engine {
  const bus = createMasterBus(context, testDrive);
  let voice: Voice | null = null;
  let disposed = false;

  return {
    start() {
      if (disposed || voice) return;
      voice = startVoice(context, bus.input);
    },
    stop() {
      if (!voice) return;
      // Silent at the output, not just at the voice, within the documented fade-out time.
      voice.release(FADE_OUT_SECONDS - MASTER_BUS_LATENCY_SECONDS);
      voice = null;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      voice?.release(DISPOSE_FADE_SECONDS);
      voice = null;
      bus.dispose();
    },
  };
}
