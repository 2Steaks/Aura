/**
 * Listener overrides (handoff 5, ui-experience ticket 10): Layer levels and Parameters set
 * through the facade hold against the conductor's Scenes, show in the snapshot, clear on a
 * Mode change, and `resetOverrides` hands them back to the design, gliding.
 *
 * Deep Focus with its Scenes shortened, so several Scene changes fit into a short render.
 */
import { describe, expect, it } from 'vitest';
import { assertNoClicks, assertNumericallyClean } from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FLAGSHIP_PRESETS,
  LAYER_IDS,
  MODE_DEFINITIONS,
  PARAMETERS,
  type Engine,
  type EngineSnapshot,
  type ModeDefinition,
} from './index.ts';

const FAST: ModeDefinition = {
  ...MODE_DEFINITIONS['deep-focus'],
  sceneDwellSeconds: { min: 3, max: 5 },
  sceneRampSeconds: { min: 2, max: 3 },
};

function engineIn(seconds: number) {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(4),
    presets: FLAGSHIP_PRESETS,
    modes: { 'deep-focus': FAST },
  });
  engine.setMode('deep-focus');
  return { context, engine };
}

/** Every Layer level and Parameter, as one list of numbers. */
const values = (state: EngineSnapshot) => [
  ...LAYER_IDS.map((id) => state.layerLevels[id]),
  ...PARAMETERS.map(({ id }) => state.parameters[id]),
];

function sample(context: OfflineAudioContext, engine: Engine, seconds: number) {
  const states: EngineSnapshot[] = [];
  for (let t = 1; t < seconds; t += 1) at(context, t, () => states.push(engine.getState()));
  return states;
}

/** Set every Layer level and Parameter a little below its current value. */
function overrideEverything(engine: Engine) {
  const state = engine.getState();
  for (const id of LAYER_IDS) engine.setLayerLevel(id, state.layerLevels[id] * 0.9);
  for (const { id } of PARAMETERS) engine.setParameter(id, state.parameters[id] * 0.9);
}

describe('listener overrides', () => {
  it('Scenes move the Layer levels and Parameters when nothing is overridden', async () => {
    const { context, engine } = engineIn(30);
    engine.start();
    const states = sample(context, engine, 30);
    await context.startRendering();
    const first = values(states[0] as EngineSnapshot);
    expect(states.some((state) => values(state).some((value, i) => value !== first[i]))).toBe(true);
  });

  it('hold against Scenes, and show in the snapshot', async () => {
    const { context, engine } = engineIn(30);
    engine.start();
    overrideEverything(engine);
    const overridden = values(engine.getState());
    const { overrides } = engine.getState();
    expect(Object.keys(overrides.layerLevels)).toHaveLength(LAYER_IDS.length);
    expect(Object.keys(overrides.parameters)).toHaveLength(PARAMETERS.length);
    const states = sample(context, engine, 30);
    const rendered = await context.startRendering();
    assertNumericallyClean(rendered);
    for (const state of states) expect(values(state)).toEqual(overridden);
    // Scenes still came and went.
    expect(new Set(states.map((state) => state.scene?.id)).size).toBeGreaterThan(1);
  });

  it('are clamped as values are, and ignore unknown ids and non-finite values', () => {
    const { engine } = engineIn(1);
    engine.setLayerLevel('harmonic-pad', 3);
    engine.setParameter('harmonic-pad.brightness', -2);
    engine.setLayerLevel('no-such' as never, 0.5);
    engine.setParameter('harmonic-pad.brightness', Number.NaN);
    expect(engine.getState().overrides).toEqual({
      layerLevels: { 'harmonic-pad': 1 },
      parameters: { 'harmonic-pad.brightness': 0 },
    });
    engine.dispose();
  });

  it('reset hands them back to the design, gliding and click-free', async () => {
    const { context, engine } = engineIn(30);
    engine.start();
    engine.setLayerLevel('organic-noise', 0);
    engine.setParameter('harmonic-pad.brightness', 0);
    let after: EngineSnapshot | null = null;
    at(context, 12, () => engine.resetOverrides());
    at(context, 14, () => (after = engine.getState()));
    const rendered = await context.startRendering();
    assertNoClicks(rendered);
    const reset = after as EngineSnapshot | null;
    expect(reset?.overrides).toEqual({ layerLevels: {}, parameters: {} });
    expect(reset?.layerLevels['organic-noise']).toBeGreaterThan(0);
    expect(reset?.parameters['harmonic-pad.brightness']).toBeGreaterThan(0);
  });

  it('clear on a Mode change: they belonged to the last Soundscape', () => {
    const { engine } = engineIn(1);
    engine.setLayerLevel('deep-drone', 0.2);
    engine.setMode('relax');
    expect(engine.getState().overrides).toEqual({ layerLevels: {}, parameters: {} });
    engine.dispose();
  });
});
