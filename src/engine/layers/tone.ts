/**
 * Tracer tone Layer: the ticket 02 test tone moved behind the layer contract so layer
 * levels and parameters are audible in tests. Ticket 06 replaces it with the first real
 * AURA layer.
 */
import { createFadeEnvelope } from '../fade-envelope.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { Layer, LayerContext, LayerDefinition } from './layer.ts';

export type ToneParameter = 'brightness';

const PARAMETERS: Record<ToneParameter, ParameterDefinition> = {
  /** Level of the octave partial relative to its full level (half the fundamental's). */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.3, smoothingSeconds: 0.5 },
};

/** Each note is detuned by a random amount within ± this many cents, drawn from the seed. */
const DETUNE_RANGE_CENTS = 12;

/** Amplitude of the octave partial at brightness 1, relative to the fundamental. */
const OCTAVE_PARTIAL_LEVEL = 0.5;

/** A control signal shared by every voice; voices attach and detach their AudioParams. */
interface SharedControl {
  attach(param: AudioParam): void;
  detach(param: AudioParam): void;
}

interface Voice {
  /** Fade to silence and then stop. Returns the context time at which it is silent. */
  release(fadeSeconds: number): number;
}

/**
 * One note (fundamental plus octave partial) with its own start/stop fade envelope. Each
 * start gets a fresh voice, so a voice still fading out finishes its own envelope while
 * the next one fades in. Neither is ever cut off at a non-zero level.
 */
function startVoice(
  { context, random }: LayerContext,
  brightness: SharedControl,
  destination: AudioNode,
): Voice {
  const envelope = createFadeEnvelope(context);
  const detune = random.range(-DETUNE_RANGE_CENTS, DETUNE_RANGE_CENTS);
  const tone = new OscillatorNode(context, { type: 'sine', frequency: 220, detune });
  const octave = new OscillatorNode(context, { type: 'sine', frequency: 440, detune });
  // The octave's gain is driven entirely by the shared brightness signal.
  const octaveGain = new GainNode(context, { gain: 0 });
  brightness.attach(octaveGain.gain);
  tone.connect(envelope.node);
  octave.connect(octaveGain).connect(envelope.node);
  envelope.node.connect(destination);

  const now = context.currentTime;
  tone.start(now);
  octave.start(now);
  envelope.fadeIn();

  tone.onended = () => {
    tone.disconnect();
    octave.disconnect();
    brightness.detach(octaveGain.gain);
    octaveGain.disconnect();
    envelope.node.disconnect();
  };

  return {
    release(fadeSeconds) {
      const silentAt = envelope.fadeOut(fadeSeconds);
      tone.stop(silentAt);
      octave.stop(silentAt);
      return silentAt;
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
  let brightnessEnded = false;
  const brightnessControl: SharedControl = {
    attach: (param) => brightness.connect(param),
    // After dispose the control may end (disconnecting everything) before a voice does.
    detach: (param) => {
      if (!brightnessEnded) brightness.disconnect(param);
    },
  };
  let voice: Voice | null = null;
  /** When the most recently released voice reaches silence. */
  let lastSilentAt = 0;
  let disposed = false;

  return {
    output,
    start() {
      if (voice || disposed) return;
      voice = startVoice(layerContext, brightnessControl, output);
    },
    stop(fadeSeconds) {
      if (!voice) return;
      lastSilentAt = Math.max(lastSilentAt, voice.release(fadeSeconds));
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
      // Keep the shared control alive until the last voice has faded out.
      brightness.onended = () => {
        brightnessEnded = true;
        brightness.disconnect();
        output.disconnect();
      };
      brightness.stop(Math.max(context.currentTime, lastSilentAt));
    },
  };
}

export const toneLayer: LayerDefinition<ToneParameter> = {
  parameters: PARAMETERS,
  create: createTone,
};
