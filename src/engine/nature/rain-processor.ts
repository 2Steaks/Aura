/**
 * AudioWorklet processor for the Nature blender's rain (ADR 0019): an endless, never-repeating
 * field of drops, one stereo output. Seeded, so offline renders reproduce. Allocation-free in
 * `process`.
 *
 * Loaded by `loadEngineWorklets` (noise/worklets.ts); never imported by engine code directly.
 */
import { rainStream, type RainStream } from './rain-generator.ts';
import { RAIN_PROCESSOR_NAME, type RainProcessorOptions } from './protocol.ts';

declare const registerProcessor: (
  name: string,
  processor: new (options: AudioWorkletNodeOptions) => AudioWorkletProcessorLike,
) => void;
declare const AudioWorkletProcessor: new (options?: AudioWorkletNodeOptions) => {
  readonly port: MessagePort;
};
declare const sampleRate: number;

interface AudioWorkletProcessorLike {
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

class RainProcessor extends AudioWorkletProcessor implements AudioWorkletProcessorLike {
  private readonly stream: RainStream;
  /** Cleared by the source's 'end' message, letting the processor be released. */
  private alive = true;

  constructor(options: AudioWorkletNodeOptions) {
    super(options);
    this.port.onmessage = () => {
      this.alive = false;
    };
    const { seed } = options.processorOptions as RainProcessorOptions;
    this.stream = rainStream(seed, sampleRate);
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const left = outputs[0]?.[0];
    const right = outputs[0]?.[1];
    if (!left || !right) return this.alive;
    const stream = this.stream;
    for (let i = 0; i < left.length; i++) {
      stream.next();
      left[i] = stream.left;
      right[i] = stream.right;
    }
    return this.alive;
  }
}

registerProcessor(RAIN_PROCESSOR_NAME, RainProcessor);
