/**
 * A generator as a source in the graph (ADR 0021, after ADR 0008): the nature AudioWorklet when
 * its module is loaded on this context, otherwise a seamlessly looping buffer recorded from the
 * same generator. Either way, one stereo output.
 */
import { generatorStream } from './generators.ts';
import {
  NATURE_PROCESSOR_NAME,
  type GeneratorKind,
  type NatureProcessorOptions,
} from './protocol.ts';

/**
 * Seconds in a fallback buffer. Every pattern in it repeats at this period, so it is longer
 * than the noise colours' buffers; recording it takes a few tens of milliseconds, once per
 * Bloom.
 */
const FALLBACK_BUFFER_SECONDS = 12;
const LOOP_CROSSFADE_SECONDS = 0.25;

export interface GeneratedSource {
  readonly output: AudioNode;
  /** Started and stopped with the Bloom; its `ended` releases everything. */
  readonly lifetime: AudioScheduledSourceNode;
  readonly nodes: readonly AudioNode[];
}

export function createGeneratedSource(
  context: BaseAudioContext,
  kind: GeneratorKind,
  seed: number,
  worklets: boolean,
): GeneratedSource {
  if (worklets) {
    try {
      const node = new AudioWorkletNode(context, NATURE_PROCESSOR_NAME, {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        processorOptions: { kind, seed } satisfies NatureProcessorOptions,
      });
      // A worklet node has no start/stop: a silent stand-in carries the Bloom's lifetime and
      // tells the processor to stop when it ends.
      const lifetime = new ConstantSourceNode(context, { offset: 0 });
      lifetime.addEventListener('ended', () => node.port.postMessage('end'));
      return { output: node, lifetime, nodes: [node] };
    } catch {
      // Not loaded on this context: fall back below.
    }
  }
  const source = new AudioBufferSourceNode(context, {
    buffer: recorded(context, kind, seed),
    loop: true,
  });
  return { output: source, lifetime: source, nodes: [] };
}

/**
 * Whether the nature processor can be created on `context` (its module is loaded). Creates one
 * processor and releases it at once, as the noise module's probe does.
 */
export function natureWorkletAvailable(context: BaseAudioContext): boolean {
  try {
    const probe = new AudioWorkletNode(context, NATURE_PROCESSOR_NAME, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      processorOptions: { kind: 'crickets', seed: 1 } satisfies NatureProcessorOptions,
    });
    probe.port.postMessage('end');
    return true;
  } catch {
    return false;
  }
}

/** A seamlessly looping stereo buffer from the generator. */
function recorded(context: BaseAudioContext, kind: GeneratorKind, seed: number): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.round(FALLBACK_BUFFER_SECONDS * rate);
  const fade = Math.round(LOOP_CROSSFADE_SECONDS * rate);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const stream = generatorStream(kind, seed, rate);
  for (let i = 0; i < length; i++) {
    stream.next();
    left[i] = stream.left;
    right[i] = stream.right;
  }
  // The end continues into the start on an equal-power blend, as in the noise fallback.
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
