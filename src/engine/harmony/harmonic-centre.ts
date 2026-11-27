/**
 * The harmonic centre: the tonal root every Layer plays in, chosen once for the engine (from
 * the Soundscape's `harmony.rootsHz`, by the Seed) so that Layers never disagree about the key.
 * The generative director (audio-engine ticket 06) will move it over time.
 */
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';

export interface HarmonicCentre {
  readonly rootHz: number;
  /** Choose a root from a newly loaded Soundscape (heard from each Layer's next Bloom). */
  load(soundscape: Soundscape): void;
}

export function createHarmonicCentre(random: RandomSource, initial: Soundscape): HarmonicCentre {
  const choose = ({ harmony: { rootsHz } }: Soundscape) =>
    rootsHz[Math.floor(random.next() * rootsHz.length)] ?? rootsHz[0] ?? 110;
  let rootHz = choose(initial);
  return {
    get rootHz() {
      return rootHz;
    },
    load(soundscape) {
      rootHz = choose(soundscape);
    },
  };
}
