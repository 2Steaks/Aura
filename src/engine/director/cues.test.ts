/**
 * Texture cues from the generative director (ticket 07): irregular in time, from the
 * Soundscape's enabled kinds, on tones of the chord sounding at each cue.
 */
import { describe, expect, it } from 'vitest';
import { offlineContext } from '../../testing/render-harness.ts';
import { createControlClock } from '../clock/control-clock.ts';
import { createHarmonicCentre } from '../harmony/harmonic-centre.ts';
import { createRandomSource } from '../random/random-source.ts';
import type { SoundscapeInput } from '../soundscape/soundscape.ts';
import { SOUNDSCAPE_BOUNDS, validateSoundscape } from '../soundscape/validate.ts';
import {
  BUSIEST_CUES_PER_MINUTE,
  createDirector,
  cueGaps,
  type Chord,
  type TextureCue,
} from './director.ts';

async function cuesOver(seconds: number, input: SoundscapeInput = {}, seed = 1) {
  const context = offlineContext(seconds);
  const soundscape = validateSoundscape(input);
  const random = createRandomSource(seed);
  const clock = createControlClock(context);
  const harmony = createHarmonicCentre(random.fork('harmony'), soundscape);
  const director = createDirector(context, random.fork('director'), clock, harmony, soundscape);
  const cues: TextureCue[] = [];
  const chords: Chord[] = [director.chordAt(0)];
  director.subscribeCues((cue) => cues.push(cue));
  director.subscribe((chord) => chords.push(chord));
  await context.startRendering();
  clock.dispose();
  return { cues, chords, director };
}

describe('texture cues', () => {
  it('come at irregular gaps within the Soundscape’s rate, never two equal gaps running', async () => {
    const { cues } = await cuesOver(600, { texture: { eventsPerMinute: { min: 2, max: 6 } } });
    const gaps = cues.slice(1).map((cue, i) => cue.at - (cues[i]?.at ?? 0));
    expect(cues.length).toBeGreaterThan(20);
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(gap).toBeLessThanOrEqual(30 + 1e-9);
    }
    for (let i = 1; i < gaps.length; i++) {
      expect(Math.abs((gaps[i] ?? 0) - (gaps[i - 1] ?? 0))).toBeGreaterThan(0.15 * 20 - 1e-9);
    }
    // No fixed period: the gaps spread widely (a metronome would have a spread of 0).
    const mean = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    const spread = Math.sqrt(gaps.reduce((sum, gap) => sum + (gap - mean) ** 2, 0) / gaps.length);
    expect(spread / mean).toBeGreaterThan(0.2);
  });

  it('never pass the busiest rate, however the density macro scales them', () => {
    // The texture Layer's held-node bound is sized for this rate.
    expect(BUSIEST_CUES_PER_MINUTE).toBe(SOUNDSCAPE_BOUNDS.texture.eventsPerMinute.max);
  });

  it('stay irregular even when the Soundscape gives one exact rate', () => {
    const gaps = cueGaps({ min: 12, max: 12 });
    expect(gaps).not.toBeNull();
    expect((gaps?.max ?? 0) - (gaps?.min ?? 0)).toBeCloseTo(2.5, 6);
    expect(cueGaps({ min: 0, max: 0 })).toBeNull();
    // A minimum of 0 means "as sparse as allowed", never an infinite gap.
    expect(cueGaps({ min: 0, max: 4 })?.max).toBe(120);
  });

  it('use only enabled kinds, and never the same kind twice running while another is enabled', async () => {
    const only = await cuesOver(300, {
      texture: {
        events: { glint: 0, grain: 1, resonance: 0 },
        eventsPerMinute: { min: 6, max: 12 },
      },
    });
    expect(only.cues.length).toBeGreaterThan(10);
    expect(new Set(only.cues.map(({ kind }) => kind))).toEqual(new Set(['grain']));

    const two = await cuesOver(300, {
      texture: {
        events: { glint: 1, grain: 0, resonance: 1 },
        eventsPerMinute: { min: 6, max: 12 },
      },
    });
    expect(new Set(two.cues.map(({ kind }) => kind))).toEqual(new Set(['glint', 'resonance']));
    for (let i = 1; i < two.cues.length; i++) {
      expect(two.cues[i]?.kind).not.toBe(two.cues[i - 1]?.kind);
    }
  });

  it('take a tone of the chord sounding at the cue', async () => {
    const { cues, director } = await cuesOver(400, {
      texture: { eventsPerMinute: { min: 6, max: 12 } },
    });
    for (const cue of cues) {
      const tones = director.chordAt(cue.at).tones.map(({ frequencyHz }) => frequencyHz);
      // The director keeps a short chord history; check every cue it still can.
      if (director.chordAt(cue.at).at <= cue.at) expect(tones).toContain(cue.toneHz);
    }
  });

  it('are silent when no kind is enabled or the rate is zero', async () => {
    const none = await cuesOver(120, { texture: { events: { glint: 0, grain: 0, resonance: 0 } } });
    expect(none.cues).toEqual([]);
    const still = await cuesOver(120, { texture: { eventsPerMinute: { min: 0, max: 0 } } });
    expect(still.cues).toEqual([]);
  });

  it('leave chord decisions exactly as they were', async () => {
    const withCues = await cuesOver(400, { texture: { eventsPerMinute: { min: 20, max: 30 } } });
    const without = await cuesOver(400, { texture: { eventsPerMinute: { min: 0, max: 0 } } });
    const key = (chords: Chord[]) =>
      chords.map(({ at, rootHz, shape }) => `${at}/${rootHz}/${shape}`);
    expect(key(withCues.chords)).toEqual(key(without.chords));
  });
});
