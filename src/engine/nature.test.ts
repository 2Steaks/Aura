/**
 * The Nature blender through the facade (ADR 0019): each available source heard on its own is
 * healthy, gentle and alive; they share one loudness; the blend follows the marker without a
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
} from '../testing/audio-assertions.ts';
import { maxSampleDifference } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_IDS,
  loadEngineWorklets,
  MODE_DEFINITIONS,
  PRESETS,
  type Engine,
  type NatureBlend,
  type NatureSourceId,
} from './index.ts';

const SEED = 1;
const STEADY = { from: FADE_IN_SECONDS + 2 };
/** Every source at full weight and level lands here (LUFS), so the blend never lurches. */
const SOURCE_LOUDNESS = { min: -23.5, max: -20.5 };
/** Outdoor sound is never bright: rain's patter is the brightest, and still mostly mid. */
const MAX_NATURE_HIGH_BAND_SHARE = 0.15;
/** Each source's own centre on the grid. */
type Available = 'rain' | 'wind' | 'waves';
const CENTRE: Readonly<Record<Available, { x: number; y: number }>> = {
  rain: { x: 1, y: 0 },
  wind: { x: 0.5, y: 0.5 },
  waves: { x: 1, y: 1 },
};

/** Mute every Layer: the room returns nothing, so only nature is heard. */
function natureOnly(engine: Engine): Engine {
  for (const id of LAYER_IDS) engine.setLayerLevel(id, 0);
  return engine;
}

interface RenderOptions {
  readonly worklets?: boolean;
  readonly seed?: number;
  readonly setup?: (engine: Engine, context: OfflineAudioContext) => void;
}

async function render(
  seconds: number,
  { worklets = true, seed = SEED, setup = () => {} }: RenderOptions = {},
): Promise<{ rendered: AudioBuffer; engine: Engine }> {
  const context = offlineContext(seconds);
  if (worklets) expect(await loadEngineWorklets(context)).toBe(true);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: PRESETS,
    modes: MODE_DEFINITIONS,
    disableWorklets: !worklets,
  });
  setup(engine, context);
  engine.start();
  return { rendered: await context.startRendering(), engine };
}

const solo = (id: Available, level = 1): NatureBlend => ({ ...CENTRE[id], level });

function assertHealthyNature(rendered: AudioBuffer): void {
  assertNumericallyClean(rendered);
  assertNoClicks(rendered);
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

describe.each(['rain', 'wind', 'waves'] as const)('%s on its own for a minute', (id) => {
  let rendered: AudioBuffer;
  let engine: Engine;

  beforeAll(async () => {
    ({ rendered, engine } = await render(60, {
      setup: (each) => natureOnly(each).setNature(solo(id)),
    }));
    await saveRender(rendered, `nature-${id}-seed-${SEED}-60s`);
  });

  it('runs in its AudioWorklet path and is built alone', () => {
    expect(engine.getState().worklets).toBe('active');
    expect(engine.getState().nature.sounding).toEqual([id]);
  });

  it('is healthy and gentle: clean, click-free, never silent, dark enough, mono-safe', () => {
    assertHealthyNature(rendered);
  });

  it('sits at the shared nature loudness', () => {
    const lufs = integratedLoudness(rendered, STEADY);
    expect(lufs).toBeGreaterThan(SOURCE_LOUDNESS.min);
    expect(lufs).toBeLessThan(SOURCE_LOUDNESS.max);
  });
});

describe('how each source moves', () => {
  const movement: Partial<Record<NatureSourceId, number>> = {};

  beforeAll(async () => {
    for (const id of ['rain', 'wind', 'waves'] as const) {
      const { rendered } = await render(60, {
        setup: (each) => natureOnly(each).setNature(solo(id)),
      });
      movement[id] = movementDb(rendered);
    }
  });

  it('rain wanders gently, heavier and lighter, never surging', () => {
    expect(movement.rain).toBeGreaterThan(0.5);
    expect(movement.rain).toBeLessThan(6);
  });

  it('wind gusts: clearly rising and falling', () => {
    expect(movement.wind).toBeGreaterThan(3);
    expect(movement.wind).toBeLessThan(14);
  });

  it('waves break and wash: the deepest movement of the three', () => {
    expect(movement.waves).toBeGreaterThan(8);
    expect(movement.waves).toBeGreaterThan(movement.wind ?? Infinity);
  });
});

describe('the rain fallback without worklets', () => {
  it('sounds as healthy, at the same loudness', async () => {
    const { rendered, engine } = await render(30, {
      worklets: false,
      setup: (each) => natureOnly(each).setNature(solo('rain')),
    });
    expect(engine.getState().worklets).toBe('fallback');
    assertHealthyNature(rendered);
    const lufs = integratedLoudness(rendered, STEADY);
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

  it('follows a drag across the grid without a click or a jolt', async () => {
    const { rendered, engine } = await render(40, {
      setup: (each, context) => {
        natureOnly(each).setNature(solo('rain', 0.9));
        // A slow drag from rain, across the storm cell, to wind, in small steps.
        for (let step = 1; step <= 40; step++) {
          const p = step / 40;
          at(context, 12 + p * 8, () => each.setNature({ x: 1 - 0.5 * p, y: 0.5 * p, level: 0.9 }));
        }
      },
    });
    await saveRender(rendered, `nature-drag-rain-to-wind-seed-${SEED}`);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoLoudnessJump(rendered, 3, STEADY);
    expect(engine.getState().nature.weights.wind).toBeCloseTo(1, 12);
  });

  it('plays nothing from cells whose sources are not available yet', async () => {
    const { engine } = await render(8, {
      setup: (each) => natureOnly(each).setNature({ x: 0, y: 0, level: 1 }),
    });
    expect(engine.getState().nature.weights.birds).toBe(1);
    expect(engine.getState().nature.sounding).toEqual([]);
  });

  it('releases a source a few seconds after the marker leaves it, silently', async () => {
    const { rendered, engine } = await render(30, {
      setup: (each, context) => {
        natureOnly(each).setNature(solo('rain'));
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
        natureOnly(each).setNature(solo('waves'));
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
        each.setNature(solo('rain', 0.8));
        at(context, 10, () => each.setMode('relax'));
      },
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    expect(engine.getState().nature.sounding).toEqual(['rain']);
    expect(engine.getState().nature.blend).toEqual(solo('rain', 0.8));
  });
});
