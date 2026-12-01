/**
 * Recorded lanes (ADR 0025, ADR 0026) through the facade, with synthetic material in place of
 * recordings. A sequence lane: silent until the bank arrives, then phrases in a seeded order with
 * none again within the last few, overlapping on equal-power cross-fades with no dip or surge,
 * click-free; the same Seed gives the same order; a stop fades to silence; another Soundscape
 * lets it go. An events lane: one-shots at about its rate, never more at once than its cap, none
 * again within the last few, click-free, alongside a sequence lane.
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
  NO_REPEAT_WINDOW,
  PRESETS,
  type Engine,
  type ModePreset,
  type RecordedBank,
  type RecordedLane,
} from './index.ts';
import { flagshipPreset } from './modes/catalogue.ts';

const PHRASE_SECONDS = 20;
const PHRASES = 5;
const POPS = 6;
const POP_SECONDS = 0.4;

const PHRASE_LANE: RecordedLane = { set: 'phrases', mode: 'sequence', level: 1 };
const POP_LANE: RecordedLane = {
  set: 'pops',
  mode: 'events',
  level: 1,
  perMinute: [20, 30],
  pitchSemitones: [-2, 2],
  pan: 0.8,
  maxVoices: 2,
};

const relax = flagshipPreset('relax');
const preset = (id: string, recorded: readonly RecordedLane[]): ModePreset => ({
  ...relax,
  id: `relax.${id}`,
  name: id,
  recorded,
});
const PHRASES_ONLY = preset('test-phrases', [PHRASE_LANE]);
const POPS_ONLY = preset('test-pops', [POP_LANE]);
const BOTH = preset('test-both', [PHRASE_LANE, POP_LANE]);
const presets = [...PRESETS, PHRASES_ONLY, POPS_ONLY, BOTH];

function buffer(
  context: BaseAudioContext,
  seconds: number,
  fill: (t: number, c: number) => number,
) {
  const made = context.createBuffer(
    2,
    Math.round(seconds * context.sampleRate),
    context.sampleRate,
  );
  for (let channel = 0; channel < 2; channel++) {
    const data = made.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = fill(i / context.sampleRate, channel);
  }
  return made;
}

/** A soft, steady chord per phrase, each on its own root; a short decaying blip per pop. */
function bank(context: BaseAudioContext): RecordedBank {
  const phrases = Array.from({ length: PHRASES }, (_, index) => {
    const root = 110 * 2 ** (index / 12);
    return buffer(
      context,
      PHRASE_SECONDS,
      (t, c) =>
        0.08 * Math.sin(2 * Math.PI * root * t) +
        0.05 * Math.sin(2 * Math.PI * root * 1.5 * t + c) +
        0.03 * Math.sin(2 * Math.PI * root * 2 * t),
    );
  });
  const pops = Array.from({ length: POPS }, (_, index) => {
    const pitch = 400 * 2 ** (index / 6);
    return buffer(
      context,
      POP_SECONDS,
      (t) => 0.3 * Math.exp(-t * 18) * Math.sin(2 * Math.PI * pitch * t),
    );
  });
  return new Map([
    ['phrases', phrases],
    ['pops', pops],
  ]);
}

/** Only the recordings: every Layer muted. */
function recordedOnly(engine: Engine): Engine {
  for (const id of LAYER_IDS) engine.setLayerLevel(id, 0);
  return engine;
}

interface RenderOptions {
  readonly seed?: number;
  readonly withBank?: boolean;
  readonly playing?: ModePreset;
  readonly setup?: (engine: Engine, context: OfflineAudioContext) => void;
}

async function render(
  seconds: number,
  { seed = 1, withBank = true, playing = PHRASES_ONLY, setup }: RenderOptions = {},
) {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode('relax', playing.id);
  recordedOnly(engine);
  if (withBank) engine.setRecordedBank(bank(context));
  setup?.(engine, context);
  engine.start();
  const rendered = await context.startRendering();
  return { rendered, engine };
}

const lane = (engine: Engine, set: string) =>
  engine.getState().recorded.lanes.find((each) => each.set === set);

function expectNoRepeats(played: readonly number[], count: number): void {
  const window = Math.min(NO_REPEAT_WINDOW, count - 1);
  for (let i = 0; i < played.length; i++) {
    const recent = played.slice(Math.max(0, i - window), i);
    expect(recent, `sound ${i}`).not.toContain(played[i]);
  }
}

describe('a sequence lane', () => {
  it('is silent until the app hands it recordings, the bed playing alone', async () => {
    const { rendered, engine } = await render(10, { withBank: false });
    expect(engine.getState().recorded.hasBank).toBe(false);
    expect(lane(engine, 'phrases')?.played).toEqual([]);
    for (const { peak } of levelOverTime(rendered, 1, { from: 1 })) expect(peak).toBe(0);
  });

  it('plays phrases in a seeded order, none again within the last few, click-free', async () => {
    const { rendered, engine } = await render(150);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    const played = lane(engine, 'phrases')?.played ?? [];
    // 150 s of 20 s phrases overlapping by 6 s: about ten.
    expect(played.length).toBeGreaterThanOrEqual(9);
    expectNoRepeats(played, PHRASES);
  });

  it('cross-fades on equal power: no dip or surge between phrases', async () => {
    const { rendered } = await render(100);
    const windows = shortTermLoudness(rendered, 3, { from: FADE_IN_SECONDS + 4 })
      .map(({ lufs }) => lufs)
      .filter(Number.isFinite);
    expect(Math.max(...windows) - Math.min(...windows)).toBeLessThan(3);
  });

  it('the same Seed plays the same order; another Seed another', async () => {
    const order = async (seed: number) =>
      lane((await render(80, { seed })).engine, 'phrases')?.played;
    const a = await order(7);
    expect(await order(7)).toEqual(a);
    expect(await order(8)).not.toEqual(a);
  });

  it('fades to exact silence with a stop', async () => {
    const { rendered } = await render(40, {
      setup: (engine, context) => at(context, 25, () => engine.stop()),
    });
    assertNoClicks(rendered);
    for (const { peak } of levelOverTime(rendered, 1, { from: 34 })) expect(peak).toBe(0);
  });

  it('lets it go for a Soundscape without recordings, click-free', async () => {
    const { rendered, engine } = await render(60, {
      setup: (each, context) => at(context, 25, () => each.setMode('relax', 'relax.flagship')),
    });
    assertNoClicks(rendered);
    expect(engine.getState().recorded.lanes).toEqual([]);
  });
});

describe('an events lane', () => {
  it('scatters one-shots at about its rate, none again within the last few, click-free', async () => {
    const seconds = 120;
    const { rendered, engine } = await render(seconds, { playing: POPS_ONLY });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    const played = lane(engine, 'pops')?.played ?? [];
    // 20–30 a minute over two minutes (plus a horizon scheduled ahead), skips at the cap aside.
    expect(played.length).toBeGreaterThan(25);
    expect(played.length).toBeLessThan(80);
    expectNoRepeats(played, POPS);
  });

  it('never sounds more at once than its cap', async () => {
    const dense: ModePreset = preset('test-dense', [
      { ...POP_LANE, perMinute: [600, 600], maxVoices: 2 } as RecordedLane,
    ]);
    const context = offlineContext(20);
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      presets: [...presets, dense],
      modes: MODE_DEFINITIONS,
    });
    engine.setMode('relax', dense.id);
    recordedOnly(engine);
    engine.setRecordedBank(bank(context));
    engine.start();
    await context.startRendering();
    // 600 a minute of 0.4 s sounds would overlap about four deep; the cap holds it to two, so
    // well under the 200 due were played.
    const played = lane(engine, 'pops')?.played.length ?? 0;
    expect(played).toBeGreaterThan(20);
    expect(played).toBeLessThan(120);
  });

  it('plays beside a sequence lane, each keeping its own order', async () => {
    const { rendered, engine } = await render(90, { playing: BOTH });
    assertNoClicks(rendered);
    expect(lane(engine, 'phrases')?.played.length).toBeGreaterThan(4);
    expect(lane(engine, 'pops')?.played.length).toBeGreaterThan(15);
  });
});
