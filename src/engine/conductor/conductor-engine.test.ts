/**
 * The conductor through the facade (sound design ticket 04): a Mode with Scenes evolves, the
 * snapshot reports the Preset and the Scene, Scene changes are click-free and free of loudness
 * jumps, a Scene never moves the root, and the same Seed renders the same evolution.
 *
 * These renders use Deep Focus's flagship Preset with a shortened copy of its definition (the
 * same Scenes, dwell and ramp scaled down), so several Scene changes fit into a short render.
 * The full-length behaviour is `deep-focus-evolution.test.ts`'s job.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  shortTermLoudness,
} from '../../testing/audio-assertions.ts';
import { maxSampleDifference } from '../../testing/engine-helpers.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  type Engine,
  type EngineSnapshot,
  type ModeDefinition,
} from '../index.ts';

const SEED = 1;
const RENDER_SECONDS = 90;
const SAMPLE_EVERY_SECONDS = 2;
/**
 * How much the conductor may add to the largest step between consecutive 3 s short-term
 * loudness windows, over the same render with no conductor. The material itself moves (the
 * detuned pairs' beating and the swell walk reach about 2.7 LU per 3 s in Deep Focus), so the
 * check is on what Scene changes add, with ramps here 4–5× faster than the real ones.
 */
const MAX_ADDED_LOUDNESS_STEP_LU = 0.5;

function largestLoudnessStep(rendered: AudioBuffer): number {
  const windows = shortTermLoudness(rendered, 3, { from: FADE_IN_SECONDS + 2 });
  let largest = 0;
  for (let i = 1; i < windows.length; i++) {
    largest = Math.max(largest, Math.abs((windows[i]?.lufs ?? 0) - (windows[i - 1]?.lufs ?? 0)));
  }
  return largest;
}

const FAST_DEEP_FOCUS: ModeDefinition = {
  ...MODE_DEFINITIONS['deep-focus'],
  sceneDwellSeconds: { min: 8, max: 14 },
  sceneRampSeconds: { min: 6, max: 10 },
};

interface Sampled {
  readonly rendered: AudioBuffer;
  readonly engine: Engine;
  readonly states: readonly EngineSnapshot[];
}

async function render(
  seed = SEED,
  seconds = RENDER_SECONDS,
  modes: Partial<Record<'deep-focus', ModeDefinition>> = { 'deep-focus': FAST_DEEP_FOCUS },
): Promise<Sampled> {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: FLAGSHIP_PRESETS,
    modes,
  });
  engine.setMode('deep-focus');
  engine.start();
  const states: EngineSnapshot[] = [];
  for (let t = SAMPLE_EVERY_SECONDS; t < seconds; t += SAMPLE_EVERY_SECONDS) {
    at(context, t, () => states.push(engine.getState()));
  }
  return { rendered: await context.startRendering(), engine, states };
}

// Each test renders (up to three 40–90 s renders), which can exceed the 15 s default when
// the full suite renders concurrently.
describe('the conductor, through the facade', { timeout: 60_000 }, () => {
  it('reports the Preset and moves through several Scenes, never one twice in a row', async () => {
    const { states } = await render();
    const first = states[0];
    expect(first?.preset).toBe('deep-focus.flagship');
    expect(first?.scene).not.toBeNull();

    const sequence: string[] = [];
    for (const state of states) {
      const id = state.scene?.id;
      if (id && sequence.at(-1) !== id) sequence.push(id);
    }
    expect(sequence.length).toBeGreaterThanOrEqual(4);
    // The last two Scenes are excluded, so no Scene returns within two changes.
    for (let i = 2; i < sequence.length; i++) {
      expect(sequence[i]).not.toBe(sequence[i - 1]);
      expect(sequence[i]).not.toBe(sequence[i - 2]);
    }
  });

  it('never moves the root and keeps the Soundscape id while Scenes change', async () => {
    const { states } = await render();
    const roots = new Set(states.map((state) => state.harmony.rootHz));
    expect(roots.size).toBe(1);
    for (const state of states) expect(state.soundscape.id).toBe('deep-focus.flagship');
  });

  it('changes Scenes without clicks or loudness jumps', async () => {
    const [{ rendered }, held] = await Promise.all([render(), render(SEED, RENDER_SECONDS, {})]);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    expect(largestLoudnessStep(rendered)).toBeLessThan(
      largestLoudnessStep(held.rendered) + MAX_ADDED_LOUDNESS_STEP_LU,
    );
  });

  it('renders the same evolution for the same Seed, and another for another Seed', async () => {
    // One after another: concurrent renders are the open reproducibility investigation's
    // condition (see the development status), not what this test is about.
    const a = await render(SEED, 40);
    const b = await render(SEED, 40);
    const c = await render(2, 40);
    expect(maxSampleDifference(a.rendered, b.rendered)).toBe(0);
    expect(a.states.map((s) => s.scene?.id)).toEqual(b.states.map((s) => s.scene?.id));
    expect(maxSampleDifference(a.rendered, c.rendered)).toBeGreaterThan(0);
  });

  it('holds the Preset with no conductor for a Mode without a definition', async () => {
    const { states } = await render(SEED, 10, {});
    for (const state of states) {
      expect(state.scene).toBeNull();
      expect(state.preset).toBe('deep-focus.flagship');
    }
  });
});

describe('setMode with a Preset id', () => {
  const engineIn = () =>
    createEngine({
      context: offlineContext(1),
      random: createRandomSource(SEED),
      presets: FLAGSHIP_PRESETS,
      modes: MODE_DEFINITIONS,
    });

  it('selects a Preset of the Mode and starts that Mode’s conductor', () => {
    const engine = engineIn();
    engine.setMode('sleep', 'sleep.flagship');
    const state = engine.getState();
    expect(state.mode).toBe('sleep');
    expect(state.preset).toBe('sleep.flagship');
    const sleepScenes = MODE_DEFINITIONS.sleep.scenes.map(({ id }) => id as string);
    expect(sleepScenes).toContain(state.scene?.id);
  });

  it('ignores an unknown Preset id and a Preset of another Mode', () => {
    const engine = engineIn();
    engine.setMode('relax', 'relax.does-not-exist');
    expect(engine.getState().mode).toBe('deep-focus');
    engine.setMode('relax', 'sleep.flagship');
    expect(engine.getState().mode).toBe('deep-focus');
    expect(engine.getState().preset).toBe('deep-focus.flagship');
  });
});
