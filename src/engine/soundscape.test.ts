/**
 * Soundscape configuration, through the facade: a loaded Soundscape is validated (clamped to
 * engine-safe bounds, visible in the snapshot), it decides what the Layers play, and a bad one
 * still produces safe, gentle output.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  bandShare,
  MAX_HIGH_BAND_SHARE,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { roomless, solo } from '../testing/engine-helpers.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  NEUTRAL_SOUNDSCAPE,
  SOUNDSCAPE_BOUNDS,
  type Engine,
  type EngineOptions,
  type SoundscapeInput,
} from './index.ts';

const SETTLED = FADE_IN_SECONDS + 0.5;
const RENDER_SECONDS = SETTLED + 6;

/** Every field pushed far outside what the engine can play safely. */
const HOSTILE: SoundscapeInput = {
  id: '',
  harmony: {
    rootsHz: [5000, Number.NaN, -3],
    pitchSet: [],
    chordShapes: [
      {
        weight: 1,
        tones: [
          { ratio: 40, weight: 9 },
          { ratio: 0.01, weight: 3 },
        ],
      },
      { weight: 1, tones: [{ ratio: 2, weight: 0 }] },
    ],
    voicingHz: { min: 5, max: 20000 },
    chordChangeSeconds: { min: 900, max: 1 },
  },
  frequency: { lowCutHz: 0, highCutHz: 40000, tiltDbPerOctave: 12 },
  modulation: { rateScale: 1000, depthScale: Infinity, stereoWidth: -4 },
  texture: { eventsPerMinute: { min: -10, max: 1e6 } },
  space: { reverbSeconds: 600, delayFeedback: 1.5 },
  layers: {
    levels: { 'harmonic-pad': 50 },
    parameters: { 'harmonic-pad.brightness': 9, 'harmonic-pad.movement': -1 },
  },
};

/** A different, valid Soundscape: higher roots, a different chord, a darker high cut. */
const ALTERNATIVE: SoundscapeInput = {
  id: 'alternative',
  harmony: {
    rootsHz: [146.83, 164.81],
    chordShapes: [
      {
        weight: 1,
        tones: [
          { ratio: 1, weight: 0.6 },
          { ratio: 5 / 4, weight: 0.4 },
          { ratio: 3 / 2, weight: 0.5 },
          { ratio: 2, weight: 0.5 },
        ],
      },
    ],
  },
  frequency: { highCutHz: 2000 },
  layers: { parameters: { 'harmonic-pad.brightness': 0.8 } },
};

async function render(
  options: Omit<EngineOptions, 'context'>,
  seconds = RENDER_SECONDS,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(1), ...options });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

const identical = (a: AudioBuffer, b: AudioBuffer) =>
  Array.from({ length: a.numberOfChannels }).every((_, ch) => {
    const x = a.getChannelData(ch);
    const y = b.getChannelData(ch);
    return x.length === y.length && x.every((sample, i) => sample === y[i]);
  });

describe('soundscape configuration', () => {
  it('plays the neutral default when no Soundscape is given', () => {
    const engine = createEngine({ context: offlineContext(1) });
    const { soundscape } = engine.getState();
    expect(soundscape.id).toBe('neutral');
    expect(soundscape.harmony.rootsHz).toEqual(NEUTRAL_SOUNDSCAPE.harmony.rootsHz);
    expect(soundscape.layers.parameters['harmonic-pad.movement']).toBe(0.6);
  });

  it('clamps every out-of-range value to engine-safe bounds (visible in the snapshot)', () => {
    const engine = createEngine({
      context: offlineContext(1),
      soundscapes: { 'deep-focus': HOSTILE },
    });
    const { soundscape, layerLevels, parameters } = engine.getState();
    const bounds = SOUNDSCAPE_BOUNDS;

    expect(soundscape.id).toBe('neutral');
    // Unusable roots dropped, the rest clamped.
    expect(soundscape.harmony.rootsHz).toEqual([
      bounds.harmony.rootHz.max,
      bounds.harmony.rootHz.min,
    ]);
    // An empty list never survives: the default fills it.
    expect(soundscape.harmony.pitchSet).toEqual(NEUTRAL_SOUNDSCAPE.harmony.pitchSet);
    // Tone ratios and weights clamped; a shape with no audible tone is dropped.
    expect(soundscape.harmony.chordShapes).toEqual([
      {
        weight: 1,
        tones: [
          { ratio: bounds.harmony.toneRatio.max, weight: 1 },
          { ratio: bounds.harmony.toneRatio.min, weight: 1 },
        ],
      },
    ]);
    expect(soundscape.harmony.voicingHz).toEqual({
      min: bounds.harmony.voicingMinHz.min,
      max: bounds.harmony.voicingMaxHz.max,
    });
    // A reversed range is ordered, then clamped.
    expect(soundscape.harmony.chordChangeSeconds).toEqual(bounds.harmony.chordChangeSeconds);
    expect(soundscape.frequency).toEqual({
      lowCutHz: bounds.frequency.lowCutHz.min,
      highCutHz: bounds.frequency.highCutHz.max,
      tiltDbPerOctave: bounds.frequency.tiltDbPerOctave.max,
    });
    expect(soundscape.modulation).toEqual({
      rateScale: bounds.modulation.rateScale.max,
      // Infinity is not a number to clamp: the default's value stands in.
      depthScale: NEUTRAL_SOUNDSCAPE.modulation.depthScale,
      stereoWidth: bounds.modulation.stereoWidth.min,
    });
    expect(soundscape.texture.eventsPerMinute).toEqual(bounds.texture.eventsPerMinute);
    expect(soundscape.space.reverbSeconds).toBe(bounds.space.reverbSeconds.max);
    expect(soundscape.space.delayFeedback).toBe(bounds.space.delayFeedback.max);
    // Starting Layer values clamped, and applied.
    expect(layerLevels['harmonic-pad']).toBe(1);
    expect(parameters['harmonic-pad.brightness']).toBe(1);
    expect(parameters['harmonic-pad.movement']).toBe(0);
    // The result can't be mutated behind the engine's back.
    expect(Object.isFrozen(soundscape.harmony.chordShapes[0]?.tones)).toBe(true);
  });

  it('still sounds safe and gentle with a hostile Soundscape', async () => {
    const rendered = await render({ soundscapes: { 'deep-focus': HOSTILE } }, SETTLED + 20);
    await saveRender(rendered, 'soundscape-hostile');

    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, 0.5);
    assertSpectralBalance(rendered, { high: { max: MAX_HIGH_BAND_SHARE } }, { from: SETTLED });
    assertRmsWithin(rendered, { min: 0.001 }, { from: SETTLED });
  });

  it('decides what the Layers play: a different Soundscape sounds measurably different', async () => {
    // Without the room, so the comparison is of what the Layer plays.
    const dry = (engine: Engine) => {
      solo(engine, 'harmonic-pad');
      engine.setParameter('harmonic-pad.reverb-send', 0);
      engine.setParameter('harmonic-pad.delay-send', 0);
    };
    const neutral = await render({}, RENDER_SECONDS, dry);
    const alternative = await render(
      { soundscapes: { 'deep-focus': ALTERNATIVE } },
      RENDER_SECONDS,
      dry,
    );
    await saveRender(alternative, 'soundscape-alternative');

    assertNumericallyClean(alternative);
    assertNoClicks(alternative);
    // Higher roots, a higher chord: the low band thins out and the centroid rises.
    const window = { from: SETTLED };
    expect(bandShare(alternative, { toHz: 140 }, window)).toBeLessThan(
      bandShare(neutral, { toHz: 140 }, window) * 0.5,
    );
    expect(spectralCentroid(alternative, window)).toBeGreaterThan(
      spectralCentroid(neutral, window) * 1.2,
    );
  });

  it('loads the selected Mode’s Soundscape: its starting values and, from the next start, its sound', async () => {
    const options = { soundscapes: { relax: ALTERNATIVE } };
    const engine = createEngine({ context: offlineContext(1), ...options });
    expect(engine.getState().soundscape.id).toBe('neutral');
    engine.setMode('relax');
    expect(engine.getState().soundscape.id).toBe('alternative');
    expect(engine.getState().parameters['harmonic-pad.brightness']).toBe(0.8);
    engine.setMode('sleep');
    expect(engine.getState().soundscape.id).toBe('neutral');
    expect(engine.getState().parameters['harmonic-pad.brightness']).toBe(0.5);

    // Selected before the start: identical to a Soundscape that was the default Mode's
    // (without the room, for exact identity: see `roomless`).
    const viaMode = await render(
      { soundscapes: { relax: roomless(ALTERNATIVE) } },
      RENDER_SECONDS,
      (each) => each.setMode('relax'),
    );
    const direct = await render({ soundscapes: { 'deep-focus': roomless(ALTERNATIVE) } });
    expect(identical(viaMode, direct)).toBe(true);
  });

  it('gives sample-identical renders for the same Seed and schedule, and different ones for another Seed', async () => {
    const scenario = (seed: number) => {
      const context = offlineContext(RENDER_SECONDS);
      const engine = createEngine({
        context,
        random: createRandomSource(seed),
        soundscapes: { 'deep-focus': roomless(ALTERNATIVE) },
      });
      engine.start();
      at(context, SETTLED, () => engine.setParameter('harmonic-pad.brightness', 0.2));
      return context.startRendering();
    };
    const first = await scenario(77);
    expect(identical(first, await scenario(77))).toBe(true);
    expect(identical(first, await scenario(78))).toBe(false);
  });
});
