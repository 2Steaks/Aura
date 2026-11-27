/**
 * The generative director and harmonic pads, through the facade: over several minutes the
 * chord changes, never straight back to a recent chord, and every change cross-fades with no
 * click, no level jump and no peak beyond what the chords themselves reach.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  MAX_HIGH_BAND_SHARE,
} from '../testing/audio-assertions.ts';
import { solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, type EngineSnapshot } from './index.ts';

const SEED = 1;
const SECONDS = 360;
/** Snapshot sampling for the chord timeline. */
const SAMPLE_EVERY = 5;
/** The neutral Soundscape's cross-fade: 16 s (its shortest gap is 45 s). */
const CROSSFADE_SECONDS = 16;

type ChordState = EngineSnapshot['harmony']['chord'];
const key = ({ rootHz, tonesHz }: ChordState) =>
  [rootHz, ...tonesHz].map((hz) => hz.toFixed(2)).join('/');

describe('generative director and harmonic pads, six minutes soloed', () => {
  let rendered: AudioBuffer;
  /** Each distinct chord, in order of its change. */
  const chords: ChordState[] = [];

  beforeAll(async () => {
    const context = offlineContext(SECONDS);
    const engine = solo(
      createEngine({ context, random: createRandomSource(SEED) }),
      'harmonic-pad',
    );
    engine.start();
    for (let time = SAMPLE_EVERY; time < SECONDS; time += SAMPLE_EVERY) {
      at(context, time, () => {
        const { chord } = engine.getState().harmony;
        if (chords[chords.length - 1]?.index !== chord.index) chords.push(chord);
      });
    }
    rendered = await context.startRendering();
    await saveRender(rendered, `pads-seed-${SEED}-${SECONDS}s`);
  }, 120_000);

  it('is healthy across every chord change: no clicks, NaN or dropouts, gentle spectrum', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    assertPeakBelow(rendered, 10 ** (-12 / 20));
    assertSpectralBalance(
      rendered,
      { high: { max: MAX_HIGH_BAND_SHARE / 10 } },
      { from: FADE_IN_SECONDS + 1 },
    );
  });

  it('keeps changing chord, never straight back to one of the last two', () => {
    expect(chords.length).toBeGreaterThanOrEqual(4);
    expect(chords.map(({ index }) => index)).toEqual(chords.map((_, i) => i));
    for (let i = 1; i < chords.length; i++) {
      const recent = chords.slice(Math.max(0, i - 2), i).map(key);
      expect(recent).not.toContain(key(chords[i] as ChordState));
    }
  });

  it('changes chords at unhurried, irregular intervals', () => {
    const gaps = chords.slice(1).map((chord, i) => chord.since - (chords[i]?.since ?? 0));
    for (const gap of gaps) {
      expect(gap).toBeGreaterThanOrEqual(45 - 1e-6);
      expect(gap).toBeLessThanOrEqual(120 + 1e-6);
    }
    expect(new Set(gaps.map((gap) => gap.toFixed(1))).size).toBe(gaps.length);
  });

  it('cross-fades each change with bounded peak and no level jump', () => {
    for (const { since } of chords.slice(1)) {
      if (since + CROSSFADE_SECONDS + 4 > SECONDS) continue;
      const before = assertRmsWithin(rendered, {}, { from: since - 4, to: since });
      const after = assertRmsWithin(
        rendered,
        {},
        {
          from: since + CROSSFADE_SECONDS,
          to: since + CROSSFADE_SECONDS + 4,
        },
      );
      const peakBefore = assertPeakBelow(rendered, 1, { from: since - 8, to: since });
      const peakAfter = assertPeakBelow(rendered, 1, {
        from: since + CROSSFADE_SECONDS,
        to: since + CROSSFADE_SECONDS + 8,
      });
      // During the cross-fade: never far above either chord's own peak…
      assertPeakBelow(rendered, Math.max(peakBefore, peakAfter) * 1.5, {
        from: since,
        to: since + CROSSFADE_SECONDS,
      });
      // …and no dip or bulge: every 2 s of it within 4 dB of the chords on either side.
      for (let t = since; t + 2 <= since + CROSSFADE_SECONDS; t += 2) {
        assertRmsWithin(
          rendered,
          {
            min: Math.min(before, after) * 10 ** (-4 / 20),
            max: Math.max(before, after) * 10 ** (4 / 20),
          },
          { from: t, to: t + 2 },
        );
      }
    }
  });
});

describe('harmonic centre in the snapshot', () => {
  it('reports the root and the voiced chord from the first moment', () => {
    const engine = createEngine({ context: offlineContext(1), random: createRandomSource(SEED) });
    const { harmony } = engine.getState();
    expect(harmony.chord.index).toBe(0);
    expect(harmony.chord.rootHz).toBeCloseTo(harmony.rootHz, 6);
    expect(harmony.chord.tonesHz.length).toBeGreaterThanOrEqual(3);
    expect([...harmony.chord.tonesHz].sort((a, b) => a - b)).toEqual(harmony.chord.tonesHz);
  });
});
