/**
 * What the organic noise Layer and its AudioWorklet processor agree on. Kept apart from the
 * processor file, which only runs inside the AudioWorkletGlobalScope.
 */
import type { NoiseColour } from './colours.ts';

export const NOISE_PROCESSOR_NAME = 'aura-noise';

/** `processorOptions` for the noise processor: one colour and seed per stereo output. */
export interface NoiseProcessorOptions {
  readonly streams: readonly { readonly colour: NoiseColour; readonly seed: number }[];
}
