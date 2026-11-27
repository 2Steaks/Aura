/**
 * Chord voicing and voice-leading (audio-engine ticket 06): where each tone of a chord sits,
 * so the harmony moves smoothly and never turns to mud. Pure functions; the director uses
 * them to voice each chord it chooses and to judge how smoothly a candidate would follow.
 *
 * Rules, in order of priority:
 * 1. Every tone sits inside the Soundscape's voicing register.
 * 2. Neighbouring tones keep a register-dependent minimum distance (`MIN_SPACING`): an octave
 *    in the bass, narrowing upwards. Close intervals low down are what makes a chord muddy.
 * 3. Among the voicings that satisfy those, prefer the one that moves least from the previous
 *    chord: common tones held (cost 0), others moving by the smallest intervals.
 * 4. Softly prefer the chord's root lowest, and the voicing near the register's centre.
 *
 * If no placement satisfies the spacing, tones are dropped: octave doublings of a pitch the
 * chord already has go first (quietest first), then the quietest of the rest, never below three.
 */
import type { Range } from '../range.ts';
import type { ChordTone } from '../soundscape/soundscape.ts';

/** A voiced chord tone: its frequency and level. */
export interface VoicedTone {
  readonly frequencyHz: number;
  readonly weight: number;
}

/**
 * Minimum distance, in semitones, between a tone and the next one up, by the lower tone's
 * frequency. Below 120 Hz a clean octave; up to 220 Hz a fifth; up to 440 Hz a major third;
 * above, a whole tone. (Close intervals low down are mud; a fourth at 250 Hz is not.)
 */
export const MIN_SPACING: readonly { readonly belowHz: number; readonly semitones: number }[] = [
  { belowHz: 120, semitones: 12 },
  { belowHz: 220, semitones: 7 },
  { belowHz: 440, semitones: 4 },
  { belowHz: Infinity, semitones: 2 },
];

/** Tones closer than this (cents) count as the same pitch: a common tone, held. */
export const COMMON_TONE_CENTS = 1;
const MIN_TONES = 3;

const cents = (a: number, b: number) => 1200 * Math.log2(b / a);
const minSpacingFor = (frequencyHz: number) =>
  (MIN_SPACING.find(({ belowHz }) => frequencyHz < belowHz) ?? { semitones: 2 }).semitones;

/** Every octave placement of `frequency` inside `register`. */
function placements(frequency: number, register: Range): number[] {
  let lowest = frequency;
  while (lowest / 2 >= register.min) lowest /= 2;
  while (lowest < register.min) lowest *= 2;
  const options: number[] = [];
  for (let f = lowest; f <= register.max; f *= 2) options.push(f);
  return options;
}

/** True if sorted frequencies keep the register-dependent spacing. */
function spaced(sorted: readonly number[]): boolean {
  for (let i = 1; i < sorted.length; i++) {
    const below = sorted[i - 1] ?? 0;
    if (cents(below, sorted[i] ?? 0) < minSpacingFor(below) * 100 - COMMON_TONE_CENTS) return false;
  }
  return true;
}

/**
 * Cost of moving from `previous` to `next`: for each new tone, the distance in semitones to the
 * nearest previous tone (0 for a common tone). Lower is smoother.
 */
export function voiceLeadingCost(
  previous: readonly VoicedTone[],
  next: readonly VoicedTone[],
): number {
  if (previous.length === 0) return 0;
  let cost = 0;
  for (const { frequencyHz } of next) {
    let nearest = Infinity;
    for (const tone of previous) {
      nearest = Math.min(nearest, Math.abs(cents(tone.frequencyHz, frequencyHz)));
    }
    cost += nearest < COMMON_TONE_CENTS ? 0 : nearest / 100;
  }
  return cost;
}

/**
 * Voice a chord: `rootHz` × each tone's ratio, placed in `register` by the rules above, as
 * close to `previous` as possible. Returns tones sorted low to high.
 */
export function voiceChord(
  rootHz: number,
  tones: readonly ChordTone[],
  register: Range,
  previous: readonly VoicedTone[],
): VoicedTone[] {
  // If the chord can't be spaced, drop tones in this order: doublings, then the quietest.
  const byWeight = [...tones].sort((a, b) => b.weight - a.weight);
  const pitchClass = ({ ratio }: ChordTone) => ((Math.log2(ratio) % 1) + 1) % 1;
  const seen: number[] = [];
  const firsts: ChordTone[] = [];
  const doublings: ChordTone[] = [];
  for (const tone of byWeight) {
    const pc = pitchClass(tone);
    if (seen.some((other) => Math.abs(other - pc) < 1e-6 || Math.abs(other - pc) > 1 - 1e-6)) {
      doublings.push(tone);
    } else {
      seen.push(pc);
      firsts.push(tone);
    }
  }
  /** Tones in order of keeping: every pitch class (loudest first), then the doublings. */
  const keepOrder = [...firsts, ...doublings];
  // Root position if it costs no more than doublings; otherwise the fullest spaced chord.
  for (let count = keepOrder.length; count >= firsts.length; count--) {
    const best = bestPlacement(rootHz, keepOrder.slice(0, count), register, previous, true);
    if (best) return best;
  }
  for (let count = keepOrder.length; count >= Math.min(MIN_TONES, keepOrder.length); count--) {
    const best = bestPlacement(rootHz, keepOrder.slice(0, count), register, previous, false);
    if (best) return best;
  }
  // Nothing spaced (a register too narrow for even three tones): the root alone, centred.
  const root = placements(rootHz, register)[0] ?? rootHz;
  return [{ frequencyHz: root, weight: byWeight[0]?.weight ?? 1 }];
}

function bestPlacement(
  rootHz: number,
  tones: readonly ChordTone[],
  register: Range,
  previous: readonly VoicedTone[],
  rootLowest: boolean,
): VoicedTone[] | null {
  const options = tones.map(({ ratio }) => placements(rootHz * ratio, register));
  if (options.some((each) => each.length === 0)) return null;
  const rootOptions = new Set(placements(rootHz, register));
  const centre = Math.sqrt(register.min * register.max);
  let best: { cost: number; voicing: VoicedTone[] } | null = null;
  const choice: number[] = new Array<number>(tones.length).fill(0);

  const visit = (index: number) => {
    if (index === tones.length) {
      const voicing = tones
        .map(({ weight }, i) => ({ frequencyHz: options[i]?.[choice[i] ?? 0] ?? 0, weight }))
        .sort((a, b) => a.frequencyHz - b.frequencyHz);
      const sorted = voicing.map(({ frequencyHz }) => frequencyHz);
      if (!spaced(sorted)) return;
      const lowest = sorted[0] ?? centre;
      if (rootLowest && !rootOptions.has(lowest)) return;
      const mean = Math.exp(sorted.reduce((sum, f) => sum + Math.log(f), 0) / sorted.length);
      const cost =
        voiceLeadingCost(previous, voicing) +
        // Root in the bass (worth 4 semitones of movement), register near the centre (soft).
        (rootOptions.has(lowest) ? 0 : 4) +
        Math.abs(cents(centre, mean)) / 1200;
      if (!best || cost < best.cost) best = { cost, voicing };
      return;
    }
    const count = options[index]?.length ?? 0;
    for (let k = 0; k < count; k++) {
      const frequency = options[index]?.[k] ?? 0;
      // Prune: spacing holds for every pair exactly when it holds for neighbours, so a pair
      // that fails now fails in every completion.
      let fits = true;
      for (let i = 0; i < index && fits; i++) {
        const other = options[i]?.[choice[i] ?? 0] ?? 0;
        const [low, high] = other < frequency ? [other, frequency] : [frequency, other];
        fits = cents(low, high) >= minSpacingFor(low) * 100 - COMMON_TONE_CENTS;
      }
      if (!fits) continue;
      choice[index] = k;
      visit(index + 1);
    }
  };
  visit(0);
  return best ? (best as { voicing: VoicedTone[] }).voicing : null;
}
