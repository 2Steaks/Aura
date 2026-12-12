/**
 * The Nature blender through the facade (ADR 0021): each available source heard on its own is
 * healthy, gentle and alive; they share one loudness (thunder's rolls reach it); the Mode
 * tempers what it should; the blend follows the marker without a
 * click or a jolt; nature fades with the engine, survives a Mode change, releases what it no
 * longer plays, and changes nothing at all while it is off.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertMonoCompatible,
  assertNoClicks,
  assertNoLoudnessJump,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertSpectralBalance,
  integratedLoudness,
  levelOverTime,
  shortTermLoudness,
} from '../testing/audio-assertions.ts';
import { maxSampleDifference } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { testPieceFetch } from '../testing/recorded.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_IDS,
  loadEngineWorklets,
  AVAILABLE_NATURE_SOURCES,
  MODE_DEFINITIONS,
  NATURE_GRID,
  natureRecordings,
  PRESETS,
  type Engine,
  type EngineOptions,
  type ModeDefinition,
  type NatureBlend,
  type NatureSourceId,
} from './index.ts';
import { flagshipPreset } from './modes/catalogue.ts';
import { designedPreset } from './modes/soundscapes/designed.ts';
import { natureWeights, sceneWeights } from './nature/grid.ts';

const SEED = 1;
const STEADY = { from: FADE_IN_SECONDS + 2 };
/** Every steady source at full weight and level lands here (LUFS), so the blend never lurches. */
const SOURCE_LOUDNESS = { min: -23.5, max: -20.5 };
/**
 * Wind is the one deliberate exception (owner's listening, 2026-12-10): its constant bed sits
 * well back in the blend, so the source is calibrated about 3 dB under the shared level rather
 * than pulled back up into it.
 */
const WIND_LOUDNESS = { min: -26.5, max: -24 };
/** Thunder is events: its rolls peak near the others' loudness, over a faint murmur. */
const THUNDER_ROLL_PEAK = { min: -23, max: -17 };
const THUNDER_MURMUR = { min: -45, max: -32 };
/** Outdoor sound is never bright: rain's patter is the brightest, and still mostly mid. */
const MAX_NATURE_HIGH_BAND_SHARE = 0.15;
/**
 * The calibration renders play in the default Mode, Deep Focus: the Mode's guardrail and tilt
 * shape nature too (ADR 0021), so calibrating in one Mode keeps the sources level with each
 * other in it. Deep Focus tempers a few sources; their expected loudness allows for that.
 */
/** The sources that play a recording (ADR 0029) in these renders. */
const RECORDED = new Set(Object.keys(natureRecordings()));
const DEEP_FOCUS_TRIMS: Readonly<Partial<Record<NatureSourceId, number>>> =
  MODE_DEFINITIONS['deep-focus'].natureTrimDb;
/**
 * A recorded source (ADR 0029) is calibrated in Relax, the one Mode Nature plays in (2026-12-01):
 * Relax's guardrail and tilt take more out of real rain's top end than out of synthesis, so a
 * recording levelled in Deep Focus would sit about 2 dB under its neighbours there.
 */
const RELAX: ModeDefinition = MODE_DEFINITIONS.relax;
const RELAX_TRIMS: Readonly<Partial<Record<NatureSourceId, number>>> = RELAX.natureTrimDb ?? {};
const temperDb = (id: Available) =>
  (RECORDED.has(id) ? RELAX_TRIMS[id] : DEEP_FOCUS_TRIMS[id]) ?? 0;

const SOURCES = [
  'birds',
  'brook',
  'rain',
  'leaves',
  'wind',
  'thunder',
  'bonfire',
  'crickets',
  'waves',
] as const;
type Available = (typeof SOURCES)[number];
/** Each source's own centre on the grid. */
const CENTRE = Object.fromEntries(
  NATURE_GRID.flatMap((row, r) => row.map((id, c) => [id, { x: c / 2, y: r / 2 }])),
) as Readonly<Record<NatureSourceId, { x: number; y: number }>>;

/** Mute every Layer: the room returns nothing, so only nature is heard. */
function natureOnly(engine: Engine): Engine {
  for (const id of LAYER_IDS) engine.setLayerLevel(id, 0);
  return engine;
}

interface RenderOptions {
  readonly worklets?: boolean;
  readonly modes?: EngineOptions['modes'];
  readonly seed?: number;
  readonly presets?: EngineOptions['presets'];
  /**
   * Play the recorded sources as shipped (ADR 0029). Default false: every source synthesised, so
   * tests of the bus itself (blend, release, Mode changes) render deterministically.
   */
  readonly recorded?: boolean;
  readonly setup?: (engine: Engine, context: OfflineAudioContext) => void;
}

async function render(
  seconds: number,
  {
    worklets = true,
    seed = SEED,
    modes = MODE_DEFINITIONS,
    presets = PRESETS,
    recorded = false,
    setup = () => {},
  }: RenderOptions = {},
): Promise<{ rendered: AudioBuffer; engine: Engine }> {
  const context = offlineContext(seconds);
  if (worklets) expect((await loadEngineWorklets(context)).all).toBe(true);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets,
    modes,
    disableWorklets: !worklets,
    ...(recorded ? {} : { natureRecordings: {} }),
  });
  // A recorded source (ADR 0029) plays its piece's recordings from the dev server.
  engine.setRecordingFetch(testPieceFetch);
  setup(engine, context);
  engine.start();
  return { rendered: await context.startRendering(), engine };
}

const solo = (id: Available, level = 1): NatureBlend => ({ ...CENTRE[id], level });

/** Each source alone, for a minute (thunder for two, to hear several rolls); rendered once. */
const solos = new Map<Available, Promise<{ rendered: AudioBuffer; engine: Engine }>>();
function soloRender(id: Available) {
  let pending = solos.get(id);
  if (!pending) {
    pending = render(id === 'thunder' ? 120 : 60, {
      recorded: true,
      setup: (each) => {
        if (RECORDED.has(id)) each.setMode('relax');
        natureOnly(each).setNature(solo(id));
      },
    });
    solos.set(id, pending);
  }
  return pending;
}

/**
 * Not clicks for a recording: real rain and fire are full of transients the detector takes for
 * clicks (a big drop near the mic rises over ten samples to 20 dB over the bed). The player's
 * joins are held click-free in `player.test.ts`, the bus's in `recorded-source.test.ts`.
 */
function assertHealthyNature(rendered: AudioBuffer, recorded = false): void {
  assertNumericallyClean(rendered);
  if (!recorded) assertNoClicks(rendered);
  assertNoSilence(rendered, { from: 0.5 });
  assertPeakBelow(rendered, 1);
  assertSpectralBalance(rendered, { high: { max: MAX_NATURE_HIGH_BAND_SHARE } }, STEADY);
  assertMonoCompatible(rendered, 2, STEADY);
}

/** Spread of 2 s window levels, dB: how much the source moves. */
function movementDb(rendered: AudioBuffer): number {
  const levels = levelOverTime(rendered, 2, STEADY).map(({ rms }) => 20 * Math.log10(rms));
  return Math.max(...levels) - Math.min(...levels);
}

/** Loudness of each 3 s window (LUFS), the heard ones only. */
const windows = (rendered: AudioBuffer) =>
  shortTermLoudness(rendered, 3, STEADY)
    .map(({ lufs }) => lufs)
    .filter(Number.isFinite);

describe.each(SOURCES)('%s on its own', (id) => {
  let rendered: AudioBuffer;
  let engine: Engine;

  beforeAll(async () => {
    ({ rendered, engine } = await soloRender(id));
    await saveRender(rendered, `nature-${id}-seed-${SEED}`);
  });

  it('runs in its AudioWorklet path and is built alone', () => {
    expect(engine.getState().worklets).toBe('active');
    expect(engine.getState().nature.sounding).toEqual([id]);
  });

  it('is healthy and gentle: clean, click-free, never silent, dark enough, mono-safe', () => {
    assertHealthyNature(rendered, RECORDED.has(id));
  });

  if (id === 'thunder') {
    it('rolls up to the shared loudness, over a faint murmur that never drops to nothing', () => {
      const heard = windows(rendered).map((lufs) => lufs - temperDb(id));
      expect(Math.max(...heard)).toBeGreaterThan(THUNDER_ROLL_PEAK.min);
      expect(Math.max(...heard)).toBeLessThan(THUNDER_ROLL_PEAK.max);
      expect(Math.min(...heard)).toBeGreaterThan(THUNDER_MURMUR.min);
      expect(Math.min(...heard)).toBeLessThan(THUNDER_MURMUR.max);
    });
  } else if (id === 'wind') {
    it('sits under the shared nature loudness, by the owner’s ear', () => {
      const lufs = integratedLoudness(rendered, STEADY) - temperDb(id);
      const off = `wind at ${lufs.toFixed(2)} LUFS: ${(-22 - lufs).toFixed(1)} dB from −22`;
      expect(lufs, off).toBeGreaterThan(WIND_LOUDNESS.min);
      expect(lufs, off).toBeLessThan(WIND_LOUDNESS.max);
    });
  } else {
    it('sits at the shared nature loudness', () => {
      const lufs = integratedLoudness(rendered, STEADY) - temperDb(id);
      // A recorded source is levelled by NATURE_RECORDING_GAIN_DB (recordings.ts): this says by how much.
      const off = `${id} at ${lufs.toFixed(2)} LUFS: ${(-22 - lufs).toFixed(1)} dB from −22`;
      expect(lufs, off).toBeGreaterThan(SOURCE_LOUDNESS.min);
      expect(lufs, off).toBeLessThan(SOURCE_LOUDNESS.max);
    });
  }
});

describe('how each source moves', () => {
  const movement: Partial<Record<Available, number>> = {};

  beforeAll(async () => {
    for (const id of SOURCES) movement[id] = movementDb((await soloRender(id)).rendered);
  });

  it('rain and the brook wander gently, never surging', () => {
    for (const id of ['rain', 'brook'] as const) {
      expect(movement[id]).toBeGreaterThan(0.5);
      expect(movement[id]).toBeLessThan(6);
    }
  });

  it('wind gusts: clearly rising and falling', () => {
    expect(movement.wind).toBeGreaterThan(3);
    expect(movement.wind).toBeLessThan(14);
  });

  it('the windy forest gusts: more movement than wind, never static', () => {
    expect(movement.leaves).toBeGreaterThan(4);
    expect(movement.leaves).toBeLessThan(20);
  });

  it('the fire flickers and the night comes and goes, within bounds', () => {
    for (const id of ['bonfire', 'crickets'] as const) {
      expect(movement[id]).toBeGreaterThan(2);
      expect(movement[id]).toBeLessThan(10);
    }
  });

  // Gentle waves lapping, recorded (nature-waves rev 2): each small wave arrives and draws back
  // with quiet between, so a minute moves about 13 dB; rev 1's continuous surf moved 4 to 8 and
  // read as wind. Bounded so it stays separate waves, never a steady wash or a crash.
  it('the ocean laps in separate small waves, within bounds; thunder moves most of all', () => {
    expect(movement.waves).toBeGreaterThan(8);
    expect(movement.waves).toBeLessThan(18);
    expect(movement.thunder).toBeGreaterThan(12);
  });

  it('birds sing in phrases and bouts, with quiet air between', () => {
    expect(movement.birds).toBeGreaterThan(8);
  });
});

describe('how the Mode tempers nature', () => {
  it('Sleep sets thunder 6 dB further back than its design', async () => {
    const loudness = async (modes: EngineOptions['modes']) => {
      const { rendered } = await render(40, {
        modes,
        setup: (each) => {
          each.setMode('sleep');
          natureOnly(each).setNature(solo('thunder'));
        },
      });
      return integratedLoudness(rendered, STEADY);
    };
    const { natureTrimDb, ...untempered } = MODE_DEFINITIONS.sleep;
    expect(natureTrimDb?.thunder).toBe(-6);
    const tempered = await loudness(MODE_DEFINITIONS);
    const asDesigned = await loudness({ ...MODE_DEFINITIONS, sleep: untempered });
    expect(tempered - asDesigned).toBeCloseTo(-6, 0);
  });
});

// The synthesised source that runs in the nature worklet; the rest are recordings or plain nodes (ADR 0029).
describe.each(['bonfire'] as const)('%s on the fallback path, without worklets', (id) => {
  it('sounds as healthy, at the same loudness', async () => {
    const { rendered, engine } = await render(30, {
      worklets: false,
      setup: (each) => natureOnly(each).setNature(solo(id)),
    });
    expect(engine.getState().worklets).toBe('fallback');
    assertHealthyNature(rendered);
    // A synthetic render in Deep Focus, whatever recording the source has: the Deep Focus trim
    // is the one that applies, not the Relax trim a recorded source gets.
    const lufs = integratedLoudness(rendered, STEADY) - (DEEP_FOCUS_TRIMS[id] ?? 0);
    expect(lufs).toBeGreaterThan(SOURCE_LOUDNESS.min);
    expect(lufs).toBeLessThan(SOURCE_LOUDNESS.max);
  });
});

describe('the blend', () => {
  it('reproduces from the same Seed: exactly on the fallback, within −100 dBFS on the worklet', async () => {
    const blend = { x: 0.8, y: 0.6, level: 0.8 };
    const setup = (each: Engine) => natureOnly(each).setNature(blend);
    const twice = async (worklets: boolean) => {
      const a = await render(12, { setup, worklets });
      const b = await render(12, { setup, worklets });
      return maxSampleDifference(a.rendered, b.rendered);
    };
    expect(await twice(false)).toBe(0);
    // Chromium's offline render with an AudioWorklet differs at float rounding (ADR 0008).
    expect(await twice(true)).toBeLessThan(1e-5);
  });

  it('follows a drag across the grid without a jolt', async () => {
    // From the brook, the steadiest source (a recording, ADR 0029: its loudness moves 1.6 dB
    // over an hour), along the top to the leaves, then down to wind, avoiding the fire cell so
    // its crackles cannot read as a loudness jump. Not clicks: the detector takes water's
    // transients for them; the bus's drags are held click-free in nature/recorded-source.test.ts
    // and on synthesis by the release and Mode-change tests below.
    const { rendered, engine } = await render(40, {
      recorded: true,
      setup: (each, context) => {
        natureOnly(each).setNature(solo('brook', 0.9));
        for (let step = 1; step <= 20; step++) {
          const p = step / 20;
          at(context, 12 + p * 7, () => each.setNature({ x: 0.5 * p, y: 0, level: 0.9 }));
        }
        for (let step = 1; step <= 20; step++) {
          const p = step / 20;
          at(context, 19 + p * 7, () => each.setNature({ x: 0.5, y: 0.5 * p, level: 0.9 }));
        }
      },
    });
    await saveRender(rendered, `nature-drag-brook-to-wind-seed-${SEED}`);
    assertNumericallyClean(rendered);
    // The drag itself (12–26 s); once wind is alone, its own swells are judged by the movement
    // bounds, not as a blend jolt.
    assertNoLoudnessJump(rendered, 3, { from: 11, to: 26 });
    expect(engine.getState().nature.weights.wind).toBeCloseTo(1, 12);
  });

  it('has every source on the grid available', () => {
    expect([...AVAILABLE_NATURE_SOURCES].sort()).toEqual([...NATURE_GRID.flat()].sort());
  });

  it('releases a source a few seconds after the marker leaves it, silently', async () => {
    const { rendered, engine } = await render(30, {
      setup: (each, context) => {
        natureOnly(each).setNature(solo('bonfire'));
        at(context, 10, () => each.setNature(solo('wind')));
      },
    });
    expect(engine.getState().nature.sounding).toEqual(['wind']);
    assertNoClicks(rendered);
  });
});

describe('nature alongside the engine', () => {
  it('changes nothing at all while off', async () => {
    // On the fallback path, which renders exactly reproducibly (ADR 0008).
    const plain = await render(10, { worklets: false });
    const off = await render(10, {
      worklets: false,
      setup: (each) => {
        each.setNature({ x: 1, y: 0, level: 1 });
        each.setNature(null);
      },
    });
    const silent = await render(10, {
      worklets: false,
      setup: (each) => each.setNature({ x: 1, y: 0, level: 0 }),
    });
    expect(maxSampleDifference(plain.rendered, off.rendered)).toBe(0);
    expect(maxSampleDifference(plain.rendered, silent.rendered)).toBe(0);
    expect(off.engine.getState().nature).toMatchObject({ blend: null, sounding: [] });
  });

  it('fades out with a stop, to exact silence, and releases its sources', async () => {
    const { rendered, engine } = await render(16, {
      setup: (each, context) => {
        natureOnly(each).setNature(solo('wind'));
        at(context, 8, () => each.stop());
      },
    });
    assertNoClicks(rendered);
    const tail = levelOverTime(rendered, 1, { from: 12 });
    for (const { peak } of tail) expect(peak).toBe(0);
    expect(engine.getState().nature.sounding).toEqual([]);
  });

  it('carries on through a Mode change, under the music', async () => {
    const { rendered, engine } = await render(40, {
      setup: (each, context) => {
        each.setNature(solo('bonfire', 0.8));
        at(context, 10, () => each.setMode('relax'));
      },
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    expect(engine.getState().nature.sounding).toEqual(['bonfire']);
    expect(engine.getState().nature.blend).toEqual(solo('bonfire', 0.8));
  });
});

describe('a designed nature Soundscape (ADR 0024)', () => {
  const designed = designedPreset(
    {
      id: 'test-fireside',
      category: 'relax',
      title: 'Test fireside',
      icon: 'bonfire',
      description: 'A fire in a breeze.',
      nature: { mix: { bonfire: 1, wind: 0.5 }, level: 1 },
      gainDb: 0,
    },
    flagshipPreset('relax'),
  );
  const presets = [...PRESETS, designed];

  it('plays its own scene in place of the listener’s blend, with every Layer silent', async () => {
    const { rendered, engine } = await render(30, {
      presets,
      setup: (each) => {
        each.setNature(solo('wind'));
        each.setMode('relax', designed.id);
      },
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: FADE_IN_SECONDS });
    const { nature, preset } = engine.getState();
    expect(preset).toBe(designed.id);
    expect(nature.scene).toEqual(designed.nature);
    expect(nature.weights).toEqual(sceneWeights({ bonfire: 1, wind: 0.5 }));
    expect([...nature.sounding].sort()).toEqual(['bonfire', 'wind']);
    // The listener's blend is kept, for when they leave.
    expect(nature.blend).toEqual(solo('wind'));
  });

  it('gives the listener’s blend back when another Soundscape plays, without a click', async () => {
    const { rendered, engine } = await render(40, {
      presets,
      setup: (each, context) => {
        each.setNature(solo('wind'));
        each.setMode('relax', designed.id);
        at(context, 10, () => each.setMode('relax', 'relax.flagship'));
      },
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    const { nature } = engine.getState();
    expect(nature.scene).toBeNull();
    expect(nature.weights).toEqual(natureWeights(CENTRE.wind.x, CENTRE.wind.y));
    expect(nature.sounding).toEqual(['wind']);
  });
});

describe('a Nature Soundscape (ticket 05)', () => {
  it('starts on its own scene, then follows the blender’s marker, without a click', async () => {
    const { rendered, engine } = await render(30, {
      setup: (each, context) => {
        each.setMode('relax', 'relax.nature');
        at(context, 12, () => each.setNature(solo('wind')));
      },
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    const { nature } = engine.getState();
    expect(nature.scene?.level).toBe(1);
    expect(nature.weights).toEqual(natureWeights(CENTRE.wind.x, CENTRE.wind.y));
    expect(nature.sounding).toEqual(['wind']);
  });

  it('before any blend, plays its own scene (rain)', async () => {
    const { engine } = await render(4, { setup: (each) => each.setMode('relax', 'relax.nature') });
    expect(engine.getState().nature.weights).toEqual(sceneWeights({ rain: 1 }));
  });
});
