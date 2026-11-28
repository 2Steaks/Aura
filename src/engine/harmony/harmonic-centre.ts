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
  /**
   * Choose a root for a Soundscape the engine moves into while playing (ticket 09): the
   * current root if the new Soundscape offers it, otherwise the offered root nearest to it in
   * pitch class (then in register), so a transition changes key only when it must, and by as
   * little as it can. No random draw: the same move, the same root.
   */
  transition(soundscape: Soundscape): void;
}

/** Within this many cents, two roots are the same pitch. */
const SAME_ROOT_CENTS = 5;

/** Cents from `a` up to `b`, folded into −600…600 (the nearer direction). */
function pitchClassCents(a: number, b: number): number {
  const cents = (((1200 * Math.log2(b / a)) % 1200) + 1200) % 1200;
  return cents > 600 ? cents - 1200 : cents;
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
    transition({ harmony: { rootsHz } }) {
      const current = rootHz;
      const distance = (candidate: number) => {
        const register = Math.abs(1200 * Math.log2(candidate / current));
        // Same pitch first; then nearest pitch class; then nearest register.
        if (register < SAME_ROOT_CENTS) return -1;
        return Math.abs(pitchClassCents(current, candidate)) * 10_000 + register;
      };
      let best = rootsHz[0] ?? current;
      for (const candidate of rootsHz) if (distance(candidate) < distance(best)) best = candidate;
      rootHz = best;
    },
  };
}
