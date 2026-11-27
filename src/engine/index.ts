export interface EngineOptions {
  /** Live AudioContext in the app, OfflineAudioContext in tests. Always injected. */
  context: BaseAudioContext;
}

export interface Engine {
  /** Begin playback with a fade-in. No-op if already playing. */
  start(): void;
  /** Fade out to silence, then release the sound sources. No-op if not playing. */
  stop(): void;
}

/** Deliberate headroom: the tracer tone peaks around -20 dBFS. */
const MASTER_LEVEL = 0.1;
const FADE_IN_SECONDS = 1.5;
const FADE_OUT_SECONDS = 1.5;

interface Voice {
  release(): void;
}

/**
 * One sound source with its own fade envelope. Each start gets a fresh voice, so a voice
 * that is still fading out finishes its own envelope while the next one fades in. Neither
 * is ever cut off at a non-zero level.
 */
function startVoice(context: BaseAudioContext, destination: AudioNode): Voice {
  const envelope = new GainNode(context, { gain: 0 });
  const tone = new OscillatorNode(context, { type: 'sine', frequency: 220 });
  tone.connect(envelope).connect(destination);

  const now = context.currentTime;
  tone.start(now);
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(1, now + FADE_IN_SECONDS);

  tone.onended = () => {
    tone.disconnect();
    envelope.disconnect();
  };

  return {
    release() {
      const releaseAt = context.currentTime;
      const endsAt = releaseAt + FADE_OUT_SECONDS;
      const gain = envelope.gain;
      // Hold the level reached so far (even mid fade-in), then ramp to exactly zero.
      gain.cancelScheduledValues(releaseAt);
      gain.setValueAtTime(gain.value, releaseAt);
      gain.linearRampToValueAtTime(0, endsAt);
      tone.stop(endsAt);
    },
  };
}

export function createEngine({ context }: EngineOptions): Engine {
  const master = new GainNode(context, { gain: MASTER_LEVEL });
  master.connect(context.destination);
  let voice: Voice | null = null;

  return {
    start() {
      if (voice) return;
      voice = startVoice(context, master);
    },
    stop() {
      if (!voice) return;
      voice.release();
      voice = null;
    },
  };
}
