/**
 * AudioWorklet processor for the algorithmic reverb (ADR 0020): one stereo input, one stereo
 * output, running `FeedbackDelayReverb`. Seeded through its options, so offline renders
 * reproduce. Allocation-free in `process`.
 *
 * Loaded by `loadEngineWorklets` (noise/worklets.ts); never imported by engine code directly.
 */
import { FeedbackDelayReverb } from './feedback-delay-reverb.ts';
import {
  REVERB_PROCESSOR_NAME,
  type ReverbMessage,
  type ReverbProcessorOptions,
} from './reverb-protocol.ts';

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

class ReverbProcessor extends AudioWorkletProcessor implements AudioWorkletProcessorLike {
  private readonly reverb: FeedbackDelayReverb;
  /** Cleared by the stage's 'end' message, letting the processor be released. */
  private alive = true;

  constructor(options: AudioWorkletNodeOptions) {
    super(options);
    const { voicing, room } = options.processorOptions as ReverbProcessorOptions;
    this.reverb = new FeedbackDelayReverb(sampleRate, voicing, room);
    this.port.onmessage = ({ data }: MessageEvent<ReverbMessage>) => {
      if (data.type === 'end') this.alive = false;
      else {
        // Rooms change only while the stage is silent: start the new one clean.
        this.reverb.configure(data.room);
        this.reverb.reset();
      }
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const input = inputs[0];
    const output = outputs[0];
    const left = output?.[0];
    const right = output?.[1];
    if (!left || !right) return this.alive;
    this.reverb.process(input?.[0], input?.[1], left, right, left.length);
    return this.alive;
  }
}

registerProcessor(REVERB_PROCESSOR_NAME, ReverbProcessor);
