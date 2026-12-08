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
  /**
   * Idle while the input is silent and the tail has died away (twice the room's decay: −120 dB),
   * outputting silence and computing nothing: on a phone the reverb was a fifth of Coloured noise's
   * cost while it sent the room nothing (2026-12-08). Sound arriving resumes it at once.
   */
  private silentFrames = 0;
  private idleAfterFrames: number;
  private idle = false;

  constructor(options: AudioWorkletNodeOptions) {
    super(options);
    const { voicing, room } = options.processorOptions as ReverbProcessorOptions;
    this.reverb = new FeedbackDelayReverb(sampleRate, voicing, room);
    this.idleAfterFrames = Math.ceil(2 * room.decaySeconds * sampleRate);
    this.port.onmessage = ({ data }: MessageEvent<ReverbMessage>) => {
      if (data.type === 'end') this.alive = false;
      else {
        // Rooms change only while the stage is silent: start the new one clean.
        this.reverb.configure(data.room);
        this.reverb.reset();
        this.idleAfterFrames = Math.ceil(2 * data.room.decaySeconds * sampleRate);
      }
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const input = inputs[0];
    const output = outputs[0];
    const left = output?.[0];
    const right = output?.[1];
    if (!left || !right) return this.alive;
    if (silent(input?.[0]) && silent(input?.[1])) {
      this.silentFrames += left.length;
      if (this.idle) return this.alive;
      if (this.silentFrames >= this.idleAfterFrames) {
        // The tail is far below hearing: start clean when sound returns.
        this.reverb.reset();
        this.idle = true;
        return this.alive;
      }
    } else {
      this.silentFrames = 0;
      this.idle = false;
    }
    this.reverb.process(input?.[0], input?.[1], left, right, left.length);
    return this.alive;
  }
}

/** Whether a block carries nothing (an absent channel, or exact zeros). */
function silent(channel: Float32Array | undefined): boolean {
  if (!channel) return true;
  for (let i = 0; i < channel.length; i += 1) if (channel[i] !== 0) return false;
  return true;
}

registerProcessor(REVERB_PROCESSOR_NAME, ReverbProcessor);
