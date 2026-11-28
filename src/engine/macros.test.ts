/**
 * Macros, gain staging and spectral guardrails (audio-engine ticket 08), through the facade:
 * each macro moves what it says in the intended direction and glides there; the nominal mix
 * sits at the loudness target with the limiter idle; the engine holds up under abuse (every
 * Layer, Parameter and macro at maximum; instant and rapid changes); and the default
 * Soundscape stays inside the spectral guardrails.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoResonance,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  bandShare,
  integratedLoudness,
  levelOverTime,
  MAX_HIGH_BAND_SHARE,
  spectralCentroid,
  stereoImage,
} from '../testing/audio-assertions.ts';
import { dry, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_IDS,
  MACRO,
  MACRO_IDS,
  PARAMETERS,
  SOUNDSCAPE_BOUNDS,
  type Engine,
  type EngineOptions,
  type MacroId,
} from './index.ts';
import { MAX_TOTAL_DEPTH } from './macros/macros.ts';
import { MAX_BANDPASS_Q, MAX_SHELVING_Q_DB } from './params/filter-limits.ts';

const SEED = 1;
/** −1 dBFS sample peak, from the architecture doc (section 5.1), not from the engine. */
const CEILING = 10 ** (-1 / 20);
/** Macros set before the start have glided home (three time constants) well before this. */
const SETTLED = FADE_IN_SECONDS + MACRO.smoothingSeconds + 2;
const db = (linear: number) => 20 * Math.log10(linear);

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
  options: Omit<EngineOptions, 'context'> = {},
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ random: createRandomSource(SEED), ...options, context });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

const withMacro =
  (id: MacroId, value: number, more: (engine: Engine) => void = () => {}) =>
  (engine: Engine) => {
    more(engine);
    engine.setMacro(id, value);
  };

describe('macros through the facade', () => {
  it('report their clamped values, ignore nonsense and leave Layer values as set', () => {
    const engine = createEngine({ context: offlineContext(1), random: createRandomSource(SEED) });
    expect(engine.getState().macros).toEqual(Object.fromEntries(MACRO_IDS.map((id) => [id, 0.5])));
    const before = engine.getState().parameters;
    engine.setMacro('brightness', 3);
    engine.setMacro('movement', -1);
    engine.setMacro('space', Number.NaN);
    engine.setMacro('nonsense' as MacroId, 1);
    const { macros, parameters } = engine.getState();
    expect(macros.brightness).toBe(1);
    expect(macros.movement).toBe(0);
    expect(macros.space).toBe(0.5);
    expect(Object.keys(macros)).toEqual([...MACRO_IDS]);
    // Macros act on top of the Parameters; what a caller (or the conductor) set stands.
    expect(parameters).toEqual(before);
  });

  it('movement leaves the level alone across its travel', async () => {
    const loudness = async (value: number) =>
      integratedLoudness(await render(SETTLED + 30, withMacro('movement', value)), {
        from: SETTLED,
      });
    const neutral = await loudness(0.5);
    for (const value of [0, 1]) expect(Math.abs((await loudness(value)) - neutral)).toBeLessThan(1);
  }, 60_000);

  it('intensity: fuller and louder, by several dB across its travel', async () => {
    const level = async (value: number) =>
      db(
        assertRmsWithin(
          await render(SETTLED + 6, withMacro('intensity', value)),
          {},
          {
            from: SETTLED,
          },
        ),
      );
    const [low, high] = [await level(0), await level(1)];
    expect(high - low).toBeGreaterThan(4);
    expect(high - low).toBeLessThan(10);
  });

  it('brightness: opens every Layer up, and closes them down', async () => {
    const centroid = async (value: number) =>
      spectralCentroid(await render(SETTLED + 6, withMacro('brightness', value)), {
        from: SETTLED,
      });
    const [dark, neutral, bright] = [await centroid(0), await centroid(0.5), await centroid(1)];
    expect(dark).toBeLessThan(neutral);
    expect(bright).toBeGreaterThan(neutral);
    // The mix's centroid follows its fundamentals, so it moves far less than the cutoffs do
    // (measured 1.27× from 0 to 1, Seed 1).
    expect(bright / dark).toBeGreaterThan(1.2);
  });

  it('movement: stills every drift at 0, deepens them at 1', async () => {
    const spread = async (value: number) => {
      const rendered = await render(
        SETTLED + 60,
        withMacro('movement', value, (engine) =>
          dry(solo(engine, 'atmospheric-foundation'), 'atmospheric-foundation'),
        ),
      );
      const series = levelOverTime(rendered, 6, { from: SETTLED }).map(({ from, to }) =>
        spectralCentroid(rendered, { from, to }),
      );
      return Math.max(...series) / Math.min(...series);
    };
    const [still, designed, lively] = [await spread(0), await spread(0.5), await spread(1)];
    expect(still).toBeLessThan(designed);
    expect(lively).toBeGreaterThan(designed);
  }, 120_000);

  it('movement never deepens routes past the Soundscape bound on depth', () => {
    expect(MAX_TOTAL_DEPTH).toBe(SOUNDSCAPE_BOUNDS.modulation.depthScale.max);
  });

  it('density: more texture events and fuller chords, never past the busiest rate', async () => {
    const soundscape = {
      harmony: { chordChangeSeconds: { min: 20, max: 24 } },
      texture: { eventsPerMinute: { min: 4, max: 8 } },
    };
    const run = async (value: number) => {
      const tones: number[] = [];
      let peakEvents = 0;
      const rendered = await render(
        150,
        (engine, context) => {
          solo(engine, 'environmental-texture');
          engine.setMacro('density', value);
          for (let time = 30; time < 150; time += 1) {
            at(context, time, () => {
              const { harmony, events } = engine.getState();
              tones.push(harmony.chord.tonesHz.length);
              peakEvents = Math.max(peakEvents, events.active);
            });
          }
        },
        { soundscapes: { 'deep-focus': soundscape } },
      );
      const energy = assertRmsWithin(rendered, {}, { from: 30 }) ** 2;
      const meanTones = tones.reduce((sum, n) => sum + n, 0) / tones.length;
      return { energy, meanTones, peakEvents };
    };
    const [sparse, dense] = [await run(0), await run(1)];
    // ×0.25 against ×2 the event rate: far more texture energy.
    expect(dense.energy / sparse.energy).toBeGreaterThan(3);
    expect(dense.meanTones).toBeGreaterThan(sparse.meanTones);
    expect(dense.peakEvents).toBeLessThanOrEqual(4);
  }, 120_000);

  it('space: more of the room at 1, almost none at 0', async () => {
    const width = async (value: number) =>
      stereoImage(
        await render(
          SETTLED + 6,
          withMacro('space', value, (e) => solo(e, 'harmonic-pad')),
        ),
        { from: SETTLED },
      ).widthDb;
    const [close, neutral, far] = [await width(0), await width(0.5), await width(1)];
    expect(close).toBeLessThan(neutral);
    expect(far).toBeGreaterThan(neutral);
  });

  it('texture: tilts noise and texture against the tonal Layers', async () => {
    const level = async (layer: 'organic-noise' | 'harmonic-pad', value: number) =>
      db(
        assertRmsWithin(
          await render(
            SETTLED + 4,
            withMacro('texture', value, (e) => solo(e, layer)),
          ),
          {},
          { from: SETTLED },
        ),
      );
    // Defaults: noise −6 to +6 dB, tones a third as far the other way.
    expect((await level('organic-noise', 1)) - (await level('organic-noise', 0))).toBeCloseTo(
      12,
      0,
    );
    expect((await level('harmonic-pad', 0)) - (await level('harmonic-pad', 1))).toBeCloseTo(4, 0);
  });

  it('glide over a few seconds: an instant full-scale change has no step or click', async () => {
    const jumpAt = 20;
    const rendered = await render(jumpAt + 30, (engine, context) => {
      at(context, jumpAt, () => {
        for (const id of MACRO_IDS) engine.setMacro(id, 1);
      });
      at(context, jumpAt + 12, () => {
        for (const id of MACRO_IDS) engine.setMacro(id, 0);
      });
    });
    await saveRender(rendered, `macros-jump-seed-${SEED}`);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
    const window = (from: number) => db(assertRmsWithin(rendered, {}, { from, to: from + 2 }));
    const settled = (jump: number) => jump + MACRO.smoothingSeconds + 2;
    // Each jump is heard (all-1 louder, all-0 quieter, by several dB)…
    const rise = window(settled(jumpAt)) - window(jumpAt - 2);
    const fall = window(settled(jumpAt)) - window(settled(jumpAt + 12));
    expect(rise).toBeGreaterThan(2);
    expect(fall).toBeGreaterThan(2);
    // …as a glide, not a step: no half second carries more than 40% of its jump (a 4 s
    // exponential glide puts about 30% in its first half second; measured 29% on the fall).
    const largestStep = (from: number) => {
      const levels = levelOverTime(rendered, 0.5, { from, to: from + 10 }).map(({ rms }) =>
        db(rms),
      );
      return Math.max(...levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level))));
    };
    expect(largestStep(jumpAt - 1)).toBeLessThan(rise * 0.4);
    expect(largestStep(jumpAt + 11)).toBeLessThan(fall * 0.4);
  });
});

describe('gain staging', () => {
  it('nominal mix: near −20 LUFS with peaks far below the limiter, over three Seeds', async () => {
    for (const seed of [1, 2, 3]) {
      const context = offlineContext(90);
      const engine = createEngine({ context, random: createRandomSource(seed) });
      engine.start();
      const rendered = await context.startRendering();
      const window = { from: FADE_IN_SECONDS + 2 };
      // Measured −18.5 to −21.3 LUFS and −7.5 to −9.6 dBFS peaks over Seeds 1–3.
      expect(integratedLoudness(rendered, window)).toBeGreaterThan(-23);
      expect(integratedLoudness(rendered, window)).toBeLessThan(-17);
      // The limiter's threshold is −1.5 dBFS; nominal programme stays 6 dB clear of it.
      assertPeakBelow(rendered, 10 ** (-6 / 20));
    }
  }, 120_000);

  it('a Soundscape’s output trim moves the whole output by its gain, clamped to ±6 dB', async () => {
    const window = { from: FADE_IN_SECONDS + 1 };
    const level = async (gainDb: number) =>
      db(
        assertRmsWithin(
          await render(FADE_IN_SECONDS + 4, () => {}, {
            soundscapes: { 'deep-focus': { output: { gainDb } } },
          }),
          {},
          window,
        ),
      );
    const neutral = await level(0);
    // Linear below the limiter: exactly the trim.
    expect((await level(4)) - neutral).toBeCloseTo(4, 1);
    expect((await level(-20)) - neutral).toBeCloseTo(-6, 1);
    const engine = createEngine({
      context: offlineContext(1),
      soundscapes: { 'deep-focus': { output: { gainDb: 20 } } },
    });
    expect(engine.getState().soundscape.output.gainDb).toBe(6);
  });

  it('everything at maximum: Layers, Parameters and macros; never past the ceiling, never NaN', async () => {
    const rendered = await render(120, (engine) => {
      for (const id of LAYER_IDS) engine.setLayerLevel(id, 1);
      for (const { id, definition } of PARAMETERS) engine.setParameter(id, definition.max);
      for (const id of MACRO_IDS) engine.setMacro(id, 1);
    });
    await saveRender(rendered, `everything-max-seed-${SEED}`);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
  }, 60_000);

  it('rapid repeated changes stay click-free, clean and bounded', async () => {
    const stream = createRandomSource(99);
    const rendered = await render(40, (engine, context) => {
      // Every 50 ms for 30 s: a random macro, Parameter and Layer level, anywhere in range.
      for (let time = 5; time < 35; time += 0.05) {
        const macro = MACRO_IDS[Math.floor(stream.next() * MACRO_IDS.length)] ?? 'intensity';
        const parameter = PARAMETERS[Math.floor(stream.next() * PARAMETERS.length)];
        const layer = LAYER_IDS[Math.floor(stream.next() * LAYER_IDS.length)] ?? 'harmonic-pad';
        const [m, p, l] = [stream.next(), stream.next(), stream.next()];
        at(context, time, () => {
          engine.setMacro(macro, m);
          if (parameter) {
            const { min, max } = parameter.definition;
            engine.setParameter(parameter.id, min + p * (max - min));
          }
          engine.setLayerLevel(layer, l);
        });
      }
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
  }, 60_000);
});

describe('spectral guardrails', () => {
  it('default Soundscape at nominal: little air, little sub, no whistling resonance', async () => {
    const window = { from: FADE_IN_SECONDS + 2 };
    const mix = await render(60);
    // Design envelope (sound-design language): under 7% above 4 kHz, under 15% below 60 Hz.
    expect(bandShare(mix, { fromHz: 4000 }, window)).toBeLessThan(0.07);
    expect(bandShare(mix, { fromHz: 4000 }, window)).toBeLessThan(MAX_HIGH_BAND_SHARE);
    expect(bandShare(mix, { toHz: 60 }, window)).toBeLessThan(0.15);
    // Resonance is judged on the noise-like material (a tonal Layer's partials are peaks by
    // design): the noise bed, at nominal and with brightness and the macro fully open.
    const noise = await render(30, (engine) => solo(engine, 'organic-noise'));
    assertNoResonance(noise, undefined, window);
    const openNoise = await render(30, (engine) => {
      solo(engine, 'organic-noise');
      engine.setParameter('organic-noise.brightness', 1);
      engine.setMacro('brightness', 1);
    });
    assertNoResonance(openNoise, undefined, { from: SETTLED });
  }, 60_000);

  it('a darker Soundscape tilt and high-cut take the top end down at the master', async () => {
    const window = { from: FADE_IN_SECONDS + 2 };
    const air = async (frequency: { highCutHz?: number; tiltDbPerOctave?: number }) =>
      bandShare(
        await render(20, () => {}, {
          soundscapes: { 'deep-focus': { frequency } },
        }),
        { fromHz: 2500 },
        window,
      );
    const neutral = await air({});
    expect(await air({ tiltDbPerOctave: -4 })).toBeLessThan(neutral * 0.5);
    expect(await air({ highCutHz: 2000 })).toBeLessThan(neutral);
  });

  describe('filter resonance limits', () => {
    const created: BiquadFilterNode[] = [];
    const Native = globalThis.BiquadFilterNode;
    beforeEach(() => {
      created.length = 0;
      globalThis.BiquadFilterNode = class extends Native {
        constructor(context: BaseAudioContext, options?: BiquadFilterOptions) {
          super(context, options);
          created.push(this);
        }
      };
    });
    afterEach(() => {
      globalThis.BiquadFilterNode = Native;
    });

    it('every filter the engine builds keeps its Q within its type’s cap', async () => {
      await render(30, (engine) => {
        for (const { id, definition } of PARAMETERS) engine.setParameter(id, definition.max);
        for (const id of MACRO_IDS) engine.setMacro(id, 1);
      });
      expect(created.length).toBeGreaterThan(10);
      for (const filter of created) {
        const q = filter.Q.value;
        if (filter.type === 'lowpass' || filter.type === 'highpass') {
          expect(q).toBeLessThanOrEqual(MAX_SHELVING_Q_DB + 1e-6);
        } else if (filter.type === 'bandpass') {
          expect(q).toBeLessThanOrEqual(MAX_BANDPASS_Q + 1e-6);
        } else {
          // Shelves ignore Q; no peaking or notch filters are used for colour.
          expect(['highshelf', 'lowshelf']).toContain(filter.type);
        }
      }
    });
  });
});
