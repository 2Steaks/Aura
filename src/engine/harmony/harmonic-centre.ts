/**
 * The harmonic centre: the tonal root every Layer plays in, chosen once for the engine (from
 * the Soundscape's `harmony.rootsHz`, by the Seed) so that Layers never disagree about the key.
 * The generative director (audio-engine ticket 06) will move it over time.
 */
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';

export interface HarmonicCentre {
  readonly rootHz: number;
  /**
   * Choose a root from a newly loaded Soundscape (heard from each Layer's next Bloom).
   * `fresh` (nothing is playing) chooses as a newly created engine would, so a Mode selected
   * before the start gives the same root as an engine created in that Mode.
   */
  load(soundscape: Soundscape, fresh: boolean): void;
}

export function createHarmonicCentre(random: RandomSource, initial: Soundscape): HarmonicCentre {
  /** Choices made so far: each is drawn on its own sub-stream. */
  let choices = 0;
  const choose = ({ harmony: { rootsHz } }: Soundscape) => {
    const stream = random.fork(`root-${choices++}`);
    return rootsHz[Math.floor(stream.next() * rootsHz.length)] ?? rootsHz[0] ?? 110;
  };
  let rootHz = choose(initial);
  return {
    get rootHz() {
      return rootHz;
    },
    load(soundscape, fresh) {
      if (fresh) choices = 0;
      rootHz = choose(soundscape);
    },
  };
}
