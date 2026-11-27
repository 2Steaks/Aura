/**
 * Where the organic noise Layer's streams come from: the AudioWorklet processor when its
 * module is loaded on this context, otherwise looping buffers of the same generators
 * (ADR 0008). Both give one stereo output per stream, in the same order.
 */
import { stereoNoise, type NoiseColour } from './colours.ts';
import { NOISE_PROCESSOR_NAME, type NoiseProcessorOptions } from './protocol.ts';

export interface NoiseStreamSpec {
  readonly colour: NoiseColour;
  readonly seed: number;
}

export interface NoiseSource {
  /** Connect stream `index`'s stereo output to `destination`. */
  connectStream(index: number, destination: AudioNode): void;
  /** Sources to start and stop with the Bloom. */
  readonly sources: readonly AudioScheduledSourceNode[];
  /** Other nodes to disconnect when the Bloom ends. */
  readonly nodes: readonly AudioNode[];
  /** Which path was taken, for the snapshot and tests. */
  readonly kind: 'worklet' | 'buffer';
}

/**
 * Seconds of noise per fallback buffer. Long enough that, under the Layer's slow filter and
 * level movement, the loop isn't heard; short enough to generate in a few milliseconds.
 */
export const FALLBACK_BUFFER_SECONDS = 8;
/** The buffer's end is crossfaded into its start over this long, so the loop has no seam. */
const LOOP_CROSSFADE_SECONDS = 0.25;

/**
 * A worklet node has no start/stop; this silent source stands in, so the Bloom lifecycle
 * (which stops sources at the end of a fade and releases on `ended`) works unchanged.
 */
function lifetimeStandIn(context: BaseAudioContext): ConstantSourceNode {
  return new ConstantSourceNode(context, { offset: 0 });
}

export function createNoiseSource(
  context: BaseAudioContext,
  streams: readonly NoiseStreamSpec[],
  allowWorklet: boolean,
): NoiseSource {
  if (streams.length === 0) {
    // Every colour disabled: nothing to play, but the Bloom still needs a lifetime.
    return {
      connectStream: () => {},
      sources: [lifetimeStandIn(context)],
      nodes: [],
      kind: 'buffer',
    };
  }
  if (allowWorklet) {
    try {
      const options: NoiseProcessorOptions = { streams };
      const node = new AudioWorkletNode(context, NOISE_PROCESSOR_NAME, {
        numberOfInputs: 0,
        numberOfOutputs: streams.length,
        outputChannelCount: streams.map(() => 2),
        processorOptions: options,
      });
      const standIn = lifetimeStandIn(context);
      // When the Bloom's sources end, tell the processor to stop so it can be released.
      standIn.addEventListener('ended', () => node.port.postMessage('end'));
      return {
        connectStream: (index, destination) => node.connect(destination, index),
        sources: [standIn],
        nodes: [node],
        kind: 'worklet',
      };
    } catch {
      // The module isn't loaded on this context (or failed): fall back below.
    }
  }
  const sources = streams.map(({ colour, seed }) => {
    const source = new AudioBufferSourceNode(context, {
      buffer: noiseBuffer(context, colour, seed),
      loop: true,
    });
    return source;
  });
  return {
    connectStream: (index, destination) => sources[index]?.connect(destination),
    sources,
    nodes: [],
    kind: 'buffer',
  };
}

/** A seamlessly looping stereo buffer of one colour, from the shared generators. */
function noiseBuffer(context: BaseAudioContext, colour: NoiseColour, seed: number): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.round(FALLBACK_BUFFER_SECONDS * rate);
  const fade = Math.round(LOOP_CROSSFADE_SECONDS * rate);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const stream = stereoNoise(colour, seed);
  // Settle the colour filters (brown's integrator especially) before recording.
  for (let i = 0; i < rate; i++) stream.next();
  for (let i = 0; i < length; i++) {
    stream.next();
    left[i] = stream.left;
    right[i] = stream.right;
  }
  // Generate `fade` more samples and blend them into the start with an equal-power curve:
  // the loop then continues from its end into its start exactly as the noise would.
  for (let i = 0; i < fade; i++) {
    stream.next();
    const t = (i + 0.5) / fade;
    const into = Math.sin((t * Math.PI) / 2);
    const outOf = Math.cos((t * Math.PI) / 2);
    left[i] = (left[i] ?? 0) * into + stream.left * outOf;
    right[i] = (right[i] ?? 0) * into + stream.right * outOf;
  }
  return buffer;
}

/**
 * Whether the noise processor can be created on `context` (its module is loaded). Creates one
 * processor and releases it at once.
 */
export function noiseWorkletAvailable(context: BaseAudioContext): boolean {
  try {
    const probe = new AudioWorkletNode(context, NOISE_PROCESSOR_NAME, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: { streams: [] } satisfies NoiseProcessorOptions,
    });
    probe.port.postMessage('end');
    return true;
  } catch {
    return false;
  }
}
