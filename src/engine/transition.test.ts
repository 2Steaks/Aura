/**
 * Soundscape transitions (audio-engine ticket 09), through the facade: a Mode change while
 * playing moves into the new Soundscape over several seconds, without a step, a click or a
 * jump in level; the key stays put when the new Soundscape allows it; rapid switching stays
 * safe; and the same Seed gives the same transition.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  bandShare,
  levelOverTime,
} from '../testing/audio-assertions.ts';
import { maxSampleDifference } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  type Engine,
  type EngineSnapshot,
  type SoundscapeInput,
} from './index.ts';
import { DEFAULT_TRANSITION_SECONDS } from './engine.ts';

const SEED = 1;
/** −1 dBFS sample peak, from the architecture doc (section 5.1), not from the engine. */
const CEILING = 10 ** (-1 / 20);
const db = (linear: number) => 20 * Math.log10(linear);

/**
 * A Soundscape far from the neutral one in every audible way it can be: a brighter major
 * vocabulary over a different set of roots that still includes the neutral G, brown noise
 * only, busier texture, a darker top end.
 */
const CONTRAST: SoundscapeInput = {
  id: 'contrast',
  harmony: {
    rootsHz: [98, 146.83],
    pitchSet: [1, 5 / 4, 3 / 2],
    chordShapes: [
      {
        weight: 1,
        tones: [
          { ratio: 1, weight: 0.7 },
          { ratio: 5 / 4, weight: 0.5 },
          { ratio: 3 / 2, weight: 0.6 },
          { ratio: 2, weight: 0.5 },
        ],
      },
    ],
  },
  frequency: { highCutHz: 3000, tiltDbPerOctave: -3 },
  texture: { noiseColours: { pink: 0, brown: 1, air: 0 }, eventsPerMinute: { min: 6, max: 10 } },
  // Brown noise alone is about 9 dB louder than the neutral colour mix; matched here, as a
  // Mode would match it (an unmatched Layer rises at up to 1.7 dB/s through a 10 s fade).
  layers: { levels: { 'organic-noise': 0.72 } },
};

/** Neutral in Deep Focus (the default Mode), the contrast in Relax. */
const SOUNDSCAPES = { relax: CONTRAST };

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void,
  seed = SEED,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    soundscapes: SOUNDSCAPES,
  });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

describe('a Soundscape transition while playing', () => {
  const switchAt = 40;
  const seconds = DEFAULT_TRANSITION_SECONDS;
  const states: { time: number; state: EngineSnapshot }[] = [];
  let rendered: AudioBuffer;
  let unswitched: AudioBuffer;

  beforeAll(async () => {
    unswitched = await render(switchAt + 60, () => {});
    rendered = await render(switchAt + 60, (engine, context) => {
      at(context, switchAt, () => engine.setMode('relax'));
      for (const time of [switchAt - 1, switchAt + 1, switchAt + seconds / 2, switchAt + 50]) {
        at(context, time, () => states.push({ time, state: engine.getState() }));
      }
    });
    await saveRender(rendered, `transition-neutral-to-contrast-seed-${SEED}`);
  }, 120_000);

  it('is healthy: no clicks, NaN or denormals, under the ceiling', async () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
  });

  it('glides: no step beyond the material’s own, and no overshoot in the overlap', async () => {
    // The tonal Layers share pitches, so 1 s levels already move by up to ~2.5 dB as their
    // phases drift: judge the transition against the same Seed with no switch.
    const largestStep = (buffer: AudioBuffer) => {
      const levels = levelOverTime(buffer, 1, { from: switchAt - 10, to: switchAt + 40 }).map(
        ({ rms }) => db(rms),
      );
      return Math.max(...levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level))));
    };
    expect(largestStep(rendered)).toBeLessThan(largestStep(unswitched) + 1);
    // Peak during the overlap: no more than 1.5 dB over the louder side's peak (a cross-fade
    // that summed two Blooms at full level would add up to 6 dB).
    const peak = (from: number, to: number) => {
      let max = 0;
      for (let channel = 0; channel < rendered.numberOfChannels; channel++) {
        const data = rendered.getChannelData(channel);
        const end = Math.round(to * rendered.sampleRate);
        for (let i = Math.round(from * rendered.sampleRate); i < end; i++) {
          max = Math.max(max, Math.abs(data[i] ?? 0));
        }
      }
      return db(max);
    };
    const sides = Math.max(peak(switchAt - 30, switchAt), peak(switchAt + 30, switchAt + 60));
    expect(peak(switchAt, switchAt + 30)).toBeLessThan(sides + 1.5);
  });

  it('arrives in the new Soundscape: darker, browner and on its chord vocabulary', async () => {
    const air = (from: number) => bandShare(rendered, { fromHz: 2000 }, { from, to: from + 10 });
    expect(air(switchAt + 40)).toBeLessThan(air(switchAt - 12) * 0.7);
    const end = states.find(({ time }) => time === switchAt + 50)?.state;
    expect(end?.soundscape.id).toBe('contrast');
    // The transition chord is a chord of the new vocabulary, on the new root's pitch set.
    const chord = end?.harmony.chord;
    const root = end?.harmony.rootHz ?? 1;
    const ratio = (chord?.rootHz ?? 0) / root;
    expect([1, 5 / 4, 3 / 2].some((each) => Math.abs(each - ratio) < 1e-9)).toBe(true);
  }, 60_000);

  it('keeps the key when the new Soundscape offers the same root', async () => {
    const before = states.find(({ time }) => time === switchAt - 1)?.state;
    const end = states.find(({ time }) => time === switchAt + 50)?.state;
    // Seed 1 picks G2 (98 Hz) from the neutral roots; the contrast offers it too.
    expect(before?.harmony.rootHz).toBe(98);
    expect(end?.harmony.rootHz).toBe(98);
  }, 60_000);

  it('reports its progress in the snapshot, and none once it has finished', async () => {
    const progress = (time: number) =>
      states.find((each) => each.time === time)?.state.transition?.progress;
    expect(states.find(({ time }) => time === switchAt - 1)?.state.transition).toBeNull();
    expect(progress(switchAt + 1)).toBeGreaterThan(0);
    expect(progress(switchAt + seconds / 2)).toBeGreaterThan(progress(switchAt + 1) ?? 1);
    expect(states.find(({ time }) => time === switchAt + 50)?.state.transition).toBeNull();
  }, 60_000);
});

describe('transitions under abuse', () => {
  it('rapid repeated switching stays under the ceiling, click-free and clean', async () => {
    const rendered = await render(45, (engine, context) => {
      // Every 0.4 s for 20 s, between the two Soundscapes (and once to the same one).
      for (let i = 0; i < 50; i++) {
        const mode = i % 5 === 4 ? 'relax' : i % 2 === 0 ? 'relax' : 'deep-focus';
        at(context, 8 + i * 0.4, () => engine.setMode(mode));
      }
    });
    await saveRender(rendered, `transition-rapid-seed-${SEED}`);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
  }, 60_000);

  it('gives the same transition for the same Seed', async () => {
    const run = () =>
      render(30, (engine, context) => at(context, 10, () => engine.setMode('relax')));
    expect(maxSampleDifference(await run(), await run())).toBe(0);
  }, 60_000);

  it('moves by the smallest step when the new Soundscape lacks the current root', async () => {
    const roots: number[] = [];
    const context = offlineContext(12);
    const engine = createEngine({
      context,
      random: createRandomSource(SEED),
      soundscapes: {
        'deep-focus': { harmony: { rootsHz: [98] } },
        // G3 is the same pitch class as G2: kept, an octave up, rather than moving key.
        relax: { harmony: { rootsHz: [110, 196] } },
        // No G at all: F♯ is a semitone away, C a fourth.
        sleep: { harmony: { rootsHz: [130.81, 92.5] } },
      },
    });
    engine.start();
    at(context, 2, () => engine.setMode('relax'));
    at(context, 3, () => roots.push(engine.getState().harmony.rootHz));
    at(context, 4, () => engine.setMode('sleep'));
    at(context, 5, () => roots.push(engine.getState().harmony.rootHz));
    await context.startRendering();
    expect(roots).toEqual([196, 92.5]);
  });
});
