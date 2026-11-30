/**
 * What the nature sources and their AudioWorklet processor agree on. Kept apart from the
 * processor file, which only runs inside the AudioWorkletGlobalScope.
 */
export const NATURE_PROCESSOR_NAME = 'aura-nature';

/** The sample-by-sample generators the processor can run (`generators.ts`). */
export type GeneratorKind = 'rain' | 'brook' | 'crackle' | 'crickets' | 'birds' | 'branches';

/** `processorOptions` for the nature processor: one generator, one stereo output. */
export interface NatureProcessorOptions {
  readonly kind: GeneratorKind;
  readonly seed: number;
}
