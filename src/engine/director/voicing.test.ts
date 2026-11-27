/**
 * Chord voicing rules: pure functions, checked directly.
 */
import { describe, expect, it } from 'vitest';
import { MIN_SPACING, voiceChord, voiceLeadingCost, type VoicedTone } from './voicing.ts';

const REGISTER = { min: 80, max: 640 };
const OPEN = [
  { ratio: 1, weight: 0.65 },
  { ratio: 3 / 2, weight: 0.6 },
  { ratio: 2, weight: 0.7 },
  { ratio: 9 / 4, weight: 0.22 },
  { ratio: 3, weight: 0.42 },
  { ratio: 4, weight: 0.24 },
];
const semitones = (a: number, b: number) => 12 * Math.log2(b / a);
const minSpacing = (hz: number) =>
  (MIN_SPACING.find(({ belowHz }) => hz < belowHz) ?? { semitones: 2 }).semitones;

function assertWellVoiced(tones: readonly VoicedTone[]): void {
  for (const { frequencyHz } of tones) {
    expect(frequencyHz).toBeGreaterThanOrEqual(REGISTER.min);
    expect(frequencyHz).toBeLessThanOrEqual(REGISTER.max);
  }
  for (let i = 1; i < tones.length; i++) {
    const below = tones[i - 1]?.frequencyHz ?? 0;
    const above = tones[i]?.frequencyHz ?? 0;
    expect(semitones(below, above)).toBeGreaterThanOrEqual(minSpacing(below) - 0.01);
  }
}

describe('voiceChord', () => {
  it('keeps every tone in the register with register-dependent spacing (no low mud)', () => {
    for (const root of [98, 110, 116.54, 130.81, 146.83]) {
      for (const ratio of [1, 9 / 8, 4 / 3, 3 / 2, 5 / 3]) {
        assertWellVoiced(voiceChord(root * ratio, OPEN, REGISTER, []));
      }
    }
  });

  it('puts the root lowest when it can', () => {
    const [lowest] = voiceChord(110, OPEN, REGISTER, []);
    expect(Math.abs(semitones(110, lowest?.frequencyHz ?? 0)) % 12).toBeCloseTo(0, 5);
  });

  it('holds a common tone and moves the rest by small steps', () => {
    const from = voiceChord(110, OPEN, REGISTER, []);
    // Up a fifth: the old fifth's pitch class is the new root.
    const to = voiceChord(165, OPEN, REGISTER, from);
    const held = to.filter(({ frequencyHz }) =>
      from.some((tone) => Math.abs(semitones(tone.frequencyHz, frequencyHz)) < 0.01),
    );
    // At least one common tone held (root position outranks holding more: rule 4 vs 3).
    expect(held.length).toBeGreaterThanOrEqual(1);
    // Smoother than voicing the same chord without regard to the previous one.
    expect(voiceLeadingCost(from, to)).toBeLessThanOrEqual(
      voiceLeadingCost(from, voiceChord(165, OPEN, REGISTER, [])),
    );
  });

  it('drops octave doublings first, never below three tones, when the register is too narrow', () => {
    const tones = voiceChord(110, OPEN, { min: 100, max: 460 }, []);
    expect(tones.length).toBeGreaterThanOrEqual(3);
    expect(tones.length).toBeLessThan(OPEN.length);
    assertWellVoiced(tones);
    // The chord's three pitch classes (root, fifth, ninth) all survive; doublings went.
    const classes = new Set(
      tones.map(({ frequencyHz }) => Math.round(((semitones(110, frequencyHz) % 12) + 12) % 12)),
    );
    expect(classes).toEqual(new Set([0, 7, 2]));
  });
});
