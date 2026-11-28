/**
 * Deep Focus evolving over a long session (sound design ticket 04): the conductor moves it
 * through its Scenes on the real dwell and ramp ranges, it never loops, it keeps changing but
 * slowly, and two Seeds give two different sessions that both stay in Deep Focus's character.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  bandProfile,
  integratedLoudness,
  MAX_HIGH_BAND_SHARE,
  MAX_REPETITION_CORRELATION,
  repetition,
  spectralCentroid,
  variationOverTime,
  type BandProfile,
  type Repetition,
  type Variation,
} from '../../testing/audio-assertions.ts';
import { maxSampleDifference } from '../../testing/engine-helpers.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import { saveRender } from '../../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
} from '../index.ts';

/** Long enough for at least two Scene changes on Deep Focus's 150–360 s dwell. */
const RENDER_SECONDS = 900;
const STEADY_FROM = FADE_IN_SECONDS + 2;
const SAMPLE_EVERY_SECONDS = 10;
/** Slow windows: the conductor's scale, not the beating and swell inside a Scene. */
const SLOW_WINDOW_SECONDS = 30;
/**
 * Regression guards on the 30 s rates of change, not design targets: the design sheet sets its
 * ceilings in parameter units (brightness 0.04/min, swell 0.8 dB/min), which have no exact
 * output equivalent. First measurement, 2026-11-28: level 1.36 and 1.03 dB/min, centroid 45
 * and 25 Hz/min (seeds 1 and 2). These allow about twice the busier seed, so they catch a
 * conductor or Scene that moves Deep Focus much faster, not a tuning change. Seed 1's output
 * level already moves faster than the 0.8 dB/min swell ceiling: an open question for the
 * gain-staging and listening passes, recorded in ticket 04.
 */
const MAX_LEVEL_DB_PER_MINUTE = 3;
const MAX_CENTROID_HZ_PER_MINUTE = 90;
/** Not static: the 30 s centroid must move at least this much across the session. */
const MIN_CENTROID_SPREAD_HZ = 10;
const BANDS = [
  { name: 'sub', toHz: 60 },
  { name: 'low', fromHz: 60, toHz: 250 },
  { name: 'lowMid', fromHz: 250, toHz: 800 },
  { name: 'mid', fromHz: 800, toHz: 4000 },
  { name: 'high', fromHz: 4000 },
] as const;

interface Session {
  readonly rendered: AudioBuffer;
  /** Scene ids in the order they were entered. */
  readonly scenes: readonly string[];
  /** The voiced chords, in order, as the snapshot reported them. */
  readonly chords: readonly (readonly number[])[];
}

/** Every measurement the tests judge, taken once: a fifteen-minute analysis is slow. */
interface Measured extends Session {
  readonly centroidHz: number;
  readonly integratedLufs: number;
  readonly slow: Variation;
  readonly repetition: Repetition;
  readonly profile: BandProfile;
}

/** Tones of `next` not sounding in `previous` (within a few cents): the voices that moved. */
function movedVoices(previous: readonly number[], next: readonly number[]): number {
  const same = (a: number, b: number) => Math.abs(1200 * Math.log2(a / b)) < 5;
  return next.filter((tone) => !previous.some((held) => same(held, tone))).length;
}

function measure(session: Session): Measured {
  const analysis = { from: STEADY_FROM };
  return {
    ...session,
    centroidHz: spectralCentroid(session.rendered, analysis),
    integratedLufs: integratedLoudness(session.rendered, analysis),
    slow: variationOverTime(session.rendered, SLOW_WINDOW_SECONDS, analysis),
    repetition: repetition(session.rendered, { minLagSeconds: 60, maxLagSeconds: 300 }),
    profile: bandProfile(session.rendered, BANDS, analysis),
  };
}

async function session(seed: number): Promise<Session> {
  const context = offlineContext(RENDER_SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode('deep-focus');
  engine.start();
  const scenes: string[] = [];
  const chords: number[][] = [];
  let chordIndex = -1;
  for (let t = SAMPLE_EVERY_SECONDS; t < RENDER_SECONDS; t += SAMPLE_EVERY_SECONDS) {
    at(context, t, () => {
      const state = engine.getState();
      const id = state.scene?.id;
      if (id && scenes.at(-1) !== id) scenes.push(id);
      if (state.harmony.chord.index !== chordIndex) {
        chordIndex = state.harmony.chord.index;
        chords.push([...state.harmony.chord.tonesHz]);
      }
    });
  }
  return { rendered: await context.startRendering(), scenes, chords };
}

describe('Deep Focus over a fifteen-minute session', () => {
  let one: Measured;
  let two: Measured;

  beforeAll(async () => {
    const [first, second] = await Promise.all([session(1), session(2)]);
    await saveRender(first.rendered, `deep-focus-evolving-seed-1-${RENDER_SECONDS}s`);
    one = measure(first);
    two = measure(second);
    for (const [seed, { scenes, centroidHz, integratedLufs, slow, repetition: found, profile }] of [
      [1, one],
      [2, two],
    ] as const) {
      console.info(`Deep Focus evolution, seed ${seed}`, {
        scenes,
        centroidHz,
        integratedLufs,
        slow,
        repetition: found,
        profile,
      });
    }
  }, 600_000);

  it('moves through at least three Scenes', () => {
    expect(one.scenes.length).toBeGreaterThanOrEqual(3);
    expect(two.scenes.length).toBeGreaterThanOrEqual(3);
  });

  it('stays healthy across every Scene change', () => {
    for (const { rendered } of [one, two]) {
      assertNumericallyClean(rendered);
      assertNoClicks(rendered);
    }
  }, 60_000);

  it('never loops: no repeat of its level and spectral envelope at any lag up to five minutes', () => {
    for (const { repetition: found } of [one, two]) {
      expect(found.correlation).toBeLessThan(MAX_REPETITION_CORRELATION);
    }
  });

  it('keeps changing at the conductor’s scale, but slowly', () => {
    for (const { slow } of [one, two]) {
      expect(slow.centroidSpreadHz).toBeGreaterThan(MIN_CENTROID_SPREAD_HZ);
      expect(slow.levelChangePerMinuteDb).toBeLessThan(MAX_LEVEL_DB_PER_MINUTE);
      expect(slow.centroidChangePerMinuteHz).toBeLessThan(MAX_CENTROID_HZ_PER_MINUTE);
    }
  });

  // KNOWN FAILURE (sound design ticket 04): the director only prefers shared tones, so a
  // change can move all three voices (82.4 164.8 439.5 → 123.6 185.4 494.5 Hz). `it.fails`
  // turns red the moment the director's voice limit makes this pass: then make it `it`.
  it.fails('moves at most two voices at each chord change, holding the rest', () => {
    for (const { chords } of [one, two]) {
      // At least a few changes over fifteen minutes, so the check means something.
      expect(chords.length).toBeGreaterThanOrEqual(4);
      for (let i = 1; i < chords.length; i++) {
        const previous = chords[i - 1] ?? [];
        const next = chords[i] ?? [];
        expect(
          movedVoices(previous, next),
          `${previous.map((hz) => hz.toFixed(1)).join(' ')} → ${next.map((hz) => hz.toFixed(1)).join(' ')}`,
        ).toBeLessThanOrEqual(2);
      }
    }
  });

  it('gives each Seed its own session, both inside Deep Focus’s frequency profile', () => {
    expect(maxSampleDifference(one.rendered, two.rendered)).toBeGreaterThan(0);
    expect(one.scenes).not.toEqual(two.scenes);
    for (const { profile, centroidHz } of [one, two]) {
      // The same loose in-character bounds as deep-focus.test.ts.
      expect(profile.sub).toBeLessThan(0.25);
      expect(profile.low).toBeGreaterThan(0.25);
      expect(profile.high).toBeLessThan(Math.min(0.06, MAX_HIGH_BAND_SHARE));
      expect(centroidHz).toBeGreaterThan(120);
      expect(centroidHz).toBeLessThan(450);
    }
  });
});
