/**
 * What the nature sources and their AudioWorklet processor agree on. Kept apart from the
 * processor file, which only runs inside the AudioWorkletGlobalScope.
 */
export const RAIN_PROCESSOR_NAME = 'aura-rain';

/** `processorOptions` for the rain processor. */
export interface RainProcessorOptions {
  readonly seed: number;
}
