/**
 * The Nature bus's sample-by-sample generators, by kind: what the AudioWorklet processor runs
 * and what the buffer fallback records. Pure and allocation-free per sample.
 */
import { birdsStream } from './birds-generator.ts';
import { cricketsStream } from './crickets-generator.ts';
import { CRACKLE, dropField, type StereoStream } from './drop-field.ts';
import type { GeneratorKind } from './protocol.ts';

export function generatorStream(
  kind: GeneratorKind,
  seed: number,
  sampleRate: number,
): StereoStream {
  switch (kind) {
    case 'crackle':
      return dropField(CRACKLE, seed, sampleRate);
    case 'crickets':
      return cricketsStream(seed, sampleRate);
    case 'birds':
      return birdsStream(seed, sampleRate);
  }
}
