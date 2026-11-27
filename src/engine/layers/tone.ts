/**
 * Tracer tone Layer: the ticket 02 test tone moved behind the layer contract so layer
 * levels and parameters are audible in tests. Ticket 06 replaces it with the first real
 * AURA layer.
 */
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { Layer, LayerContext, LayerDefinition } from './layer.ts';

const FADE_IN_SECONDS = 1.5;
const FADE_OUT_SECONDS = 1.5;

export type ToneParameter = 'brightness';

const PARAMETERS: Record<ToneParameter, ParameterDefinition> = {
  /** Level of the octave partial relative to its full level (half the fundamental's). */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.3, smoothingSeconds: 0.5 },
};

/** Each note is detuned by a random amount within ± this many cents, drawn from the seed. */
const DETUNE_RANGE_CENTS = 12;

/** Amplitude of the octave partial at brightness 1, relative to the fundamental. */
const OCTAVE_PARTIAL_LEVEL = 0.5;

interface Voice {
  release(): void;
}

/**
 * One note (fundamental plus octave partial) with its own fade envelope. Each start gets a fresh voice, so a
 * voice still fading out finishes its own envelope while the next one fades in. Neither
 * is ever cut off at a non-zero level.
 */
function startVoice(
  { context, random }: LayerContext,
  brightness: AudioNode,
  destination: AudioNode,
): Voice {
  const envelope = new GainNode(context, { gain: 0 });
  const detune = random.range(-DETUNE_RANGE_CENTS, DETUNE_RANGE_CENTS);
  const tone = new OscillatorNode(context, { type: 'sine', frequency: 220, detune });
  const octave = new OscillatorNode(context, { type: 'sine', frequency: 440, detune });
  // The octave's gain is driven entirely by the shared brightness signal.
  const octaveGain = new GainNode(context, { gain: 0 });
  brightness.connect(octaveGain.gain);
  tone.connect(envelope);
  octave.connect(octaveGain).connect(envelope);
  envelope.connect(destination);

  const now = context.currentTime;
  tone.start(now);
  octave.start(now);
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(1, now + FADE_IN_SECONDS);

  tone.onended = () => {
    tone.disconnect();
    octave.disconnect();
    brightness.disconnect(octaveGain.gain);
    octaveGain.disconnect();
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
      octave.stop(endsAt);
    },
  };
}

function createTone(layerContext: LayerContext): Layer<ToneParameter> {
  const { context } = layerContext;
  const output = new GainNode(context);
  // One smoothed control signal shared by every voice, so a change reaches voices that
  // are still fading out as well as the current one.
  const brightness = new ConstantSourceNode(context, {
    offset: PARAMETERS.brightness.default * OCTAVE_PARTIAL_LEVEL,
  });
  brightness.start();
  let voice: Voice | null = null;
  let disposed = false;

  return {
    output,
    start() {
      if (voice || disposed) return;
      voice = startVoice(layerContext, brightness, output);
    },
    stop() {
      if (!voice) return;
      voice.release();
      voice = null;
    },
    setParameter(name, value) {
      if (name === 'brightness') {
        smoothTo(
          brightness.offset,
          value * OCTAVE_PARTIAL_LEVEL,
          context,
          PARAMETERS.brightness.smoothingSeconds,
        );
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      voice?.release();
      voice = null;
      // Keep the shared control alive until the last voice has faded out.
      brightness.onended = () => {
        brightness.disconnect();
        output.disconnect();
      };
      brightness.stop(context.currentTime + FADE_OUT_SECONDS);
    },
  };
}

export const toneLayer: LayerDefinition<ToneParameter> = {
  parameters: PARAMETERS,
  create: createTone,
};
