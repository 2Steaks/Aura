/**
 * AudioWorklet processor for the organic noise Layer: endless, never-repeating coloured
 * noise, one stereo output per stream (ADR 0008). Seeded, so offline renders reproduce.
 * Allocation-free in `process` (garbage collection on the audio thread causes dropouts).
 *
 * Loaded by `loadEngineWorklets` (worklets.ts); never imported by engine code directly.
 */
import { stereoNoise, type StereoNoise } from './colours.ts';
import { NOISE_PROCESSOR_NAME, type NoiseProcessorOptions } from './protocol.ts';

declare const registerProcessor: (
  name: string,
  processor: new (options: AudioWorkletNodeOptions) => AudioWorkletProcessorLike,
) => void;
declare const AudioWorkletProcessor: new (options?: AudioWorkletNodeOptions) => {
  readonly port: MessagePort;
};

interface AudioWorkletProcessorLike {
  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean;
}

class NoiseProcessor extends AudioWorkletProcessor implements AudioWorkletProcessorLike {
  private readonly streams: StereoNoise[];
  /** Cleared by the Layer's 'end' message, letting the processor be released. */
  private alive = true;

  constructor(options: AudioWorkletNodeOptions) {
    super(options);
    this.port.onmessage = () => {
      this.alive = false;
    };
    const { streams } = options.processorOptions as NoiseProcessorOptions;
    this.streams = streams.map(({ colour, seed }) => stereoNoise(colour, seed));
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    for (let o = 0; o < this.streams.length; o++) {
      const stream = this.streams[o];
      const output = outputs[o];
      if (!stream || !output) continue;
      const left = output[0];
      const right = output[1];
      if (!left || !right) continue;
      for (let i = 0; i < left.length; i++) {
        stream.next();
        left[i] = stream.left;
        right[i] = stream.right;
      }
    }
    return this.alive;
  }
}

registerProcessor(NOISE_PROCESSOR_NAME, NoiseProcessor);
