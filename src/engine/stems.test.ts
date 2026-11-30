/**
 * The stem player (ADR 0025) through the facade, with synthetic phrases (a soft chord each, 20 s
 * long) in place of composed ones: silent until the bank arrives, then phrases in a seeded order
 * with none again within the last few, overlapping on equal-power cross-fades with no dip or
 * surge, click-free; the same Seed gives the same order; a stop fades to silence; another
 * Soundscape lets them go.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  levelOverTime,
  shortTermLoudness,
} from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_IDS,
  MODE_DEFINITIONS,
  PRESETS,
  STEM_NO_REPEAT,
  type Engine,
  type ModePreset,
  type StemBank,
} from './index.ts';
import { flagshipPreset } from './modes/catalogue.ts';

const PHRASE_SECONDS = 20;
const PHRASES = 5;

const relax = flagshipPreset('relax');
const WITH_STEMS: ModePreset = {
  ...relax,
  id: 'relax.test-stems',
  name: 'Test stems',
  stems: { set: 'test', level: 1 },
};
const presets = [...PRESETS, WITH_STEMS];

/** A soft, steady chord per phrase, each on its own root, so phrases are told apart. */
function bank(context: BaseAudioContext): StemBank {
  const phrases = Array.from({ length: PHRASES }, (_, index) => {
    const buffer = context.createBuffer(2, PHRASE_SECONDS * context.sampleRate, context.sampleRate);
    const root = 110 * 2 ** (index / 12);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        const t = i / context.sampleRate;
        data[i] =
          0.08 * Math.sin(2 * Math.PI * root * t) +
          0.05 * Math.sin(2 * Math.PI * root * 1.5 * t + channel) +
          0.03 * Math.sin(2 * Math.PI * root * 2 * t);
      }
    }
    return buffer;
  });
  return new Map([['test', phrases]]);
}

/** Only the stems: every Layer muted. */
function stemsOnly(engine: Engine): Engine {
  for (const id of LAYER_IDS) engine.setLayerLevel(id, 0);
  return engine;
}

interface RenderOptions {
  readonly seed?: number;
  readonly withBank?: boolean;
  readonly setup?: (engine: Engine, context: OfflineAudioContext) => void;
}

async function render(seconds: number, { seed = 1, withBank = true, setup }: RenderOptions = {}) {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode('relax', WITH_STEMS.id);
  stemsOnly(engine);
  if (withBank) engine.setStemBank(bank(context));
  setup?.(engine, context);
  engine.start();
  const rendered = await context.startRendering();
  return { rendered, engine };
}

describe('the stem player', () => {
  it('is silent until the app hands it phrases, the bed playing alone', async () => {
    const { rendered, engine } = await render(10, { withBank: false });
    expect(engine.getState().stems).toMatchObject({ set: 'test', played: [], recorded: false });
    for (const { peak } of levelOverTime(rendered, 1, { from: 1 })) expect(peak).toBe(0);
  });

  it('plays phrases in a seeded order, none again within the last few, click-free', async () => {
    const { rendered, engine } = await render(150);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    const { played, recorded } = engine.getState().stems;
    expect(recorded).toBe(true);
    // 150 s of 20 s phrases overlapping by 6 s: about ten.
    expect(played.length).toBeGreaterThanOrEqual(9);
    for (let i = 0; i < played.length; i++) {
      const recent = played.slice(Math.max(0, i - STEM_NO_REPEAT), i);
      expect(recent, `phrase ${i}`).not.toContain(played[i]);
    }
  });

  it('cross-fades on equal power: no dip or surge between phrases', async () => {
    const { rendered } = await render(100);
    const windows = shortTermLoudness(rendered, 3, { from: FADE_IN_SECONDS + 4 })
      .map(({ lufs }) => lufs)
      .filter(Number.isFinite);
    expect(Math.max(...windows) - Math.min(...windows)).toBeLessThan(3);
  });

  it('the same Seed plays the same order; another Seed another', async () => {
    const a = (await render(80, { seed: 7 })).engine.getState().stems.played;
    const b = (await render(80, { seed: 7 })).engine.getState().stems.played;
    const c = (await render(80, { seed: 8 })).engine.getState().stems.played;
    expect(b).toEqual(a);
    expect(c).not.toEqual(a);
  });

  it('fades to exact silence with a stop', async () => {
    const { rendered } = await render(40, {
      setup: (engine, context) => at(context, 25, () => engine.stop()),
    });
    assertNoClicks(rendered);
    for (const { peak } of levelOverTime(rendered, 1, { from: 34 })) expect(peak).toBe(0);
  });

  it('lets them go for a Soundscape without stems, click-free', async () => {
    const { rendered, engine } = await render(60, {
      setup: (each, context) => at(context, 25, () => each.setMode('relax', 'relax.flagship')),
    });
    assertNoClicks(rendered);
    expect(engine.getState().stems.set).toBeNull();
  });
});
