/**
 * Favourites and anchors (personalisation, handoff 4, ticket 07): favourites as signals,
 * anchors from highly rated states, occasional visits, and replay through the engine facade.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  variationOverTime,
} from '../testing/audio-assertions.ts';
import { maxSampleDifference } from '../testing/engine-helpers.ts';
import { offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FLAGSHIP_PRESETS,
  NEUTRAL_PREFERENCE,
  type MacroId,
  type PreferenceBias,
} from '../engine/index.ts';
import {
  ANCHOR_VISIT_EVERY,
  applyFavourite,
  createMemoryStore,
  createPersonalisation,
  fingerprintOf,
} from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);
const MINUTE = 60_000;
const CEILING = 10 ** (-1 / 20);

function facade() {
  const clock = { now: NOW };
  const personalisation = createPersonalisation({
    store: createMemoryStore(),
    clock: () => clock.now,
  });
  return { clock, personalisation };
}

/** An engine in Relax's flagship Preset with macros set: a state worth saving. */
function relax(macros: Partial<Record<MacroId, number>>, seed = 42, seconds = 1) {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: FLAGSHIP_PRESETS,
  });
  engine.setMode('relax');
  for (const [id, value] of Object.entries(macros)) engine.setMacro(id as MacroId, value);
  return { engine, context };
}

const state = (macros: Partial<Record<MacroId, number>>) => relax(macros).engine.getState();

describe('favourites', () => {
  it('adds, lists and removes; saving is a positive signal and removing undoes it', async () => {
    const { clock, personalisation } = facade();
    const saved = await personalisation.addFavourite(state({ movement: 0.2 }));
    clock.now += MINUTE;
    expect(saved).toMatchObject({ mode: 'relax', preset: 'relax.flagship' });
    expect((await personalisation.favourites()).map(({ id }) => id)).toEqual([saved.id]);
    expect((await personalisation.bias('relax')).lean.movement).toBeLessThan(0);
    await personalisation.removeFavourite(saved.id);
    expect(await personalisation.favourites()).toEqual([]);
    expect(await personalisation.bias('relax')).toEqual(NEUTRAL_PREFERENCE);
  });

  it('replays exactly: the saved fingerprint, and the same sound from the start', async () => {
    const { personalisation } = facade();
    const original = relax({ movement: 0.3, brightness: 0.7 }, 42, 20);
    original.engine.setPreferenceBias({
      lean: { intensity: 0, movement: -0.5, brightness: 0, density: 0.3 },
      narrowing: { intensity: 0, movement: 0.5, brightness: 0, density: 0.3 },
    });
    const favourite = await personalisation.addFavourite(original.engine.getState());
    // A new engine with the favourite's Seed, given the favourite's state.
    const context = offlineContext(20);
    const replayed = createEngine({
      context,
      random: createRandomSource(favourite.fingerprint.seed),
      presets: FLAGSHIP_PRESETS,
    });
    applyFavourite(replayed, favourite);
    expect(fingerprintOf(replayed.getState())).toEqual(favourite.fingerprint);
    original.engine.start();
    replayed.start();
    const a = await original.context.startRendering();
    const b = await context.startRendering();
    expect(maxSampleDifference(a, b)).toBe(0);
  }, 60_000);
});

describe('anchors', () => {
  it('a favourite liked again becomes an anchor; removing the favourite removes it', async () => {
    const { personalisation } = facade();
    const favourite = await personalisation.addFavourite(state({ movement: 0.2, brightness: 0.3 }));
    // A favourite alone (support 2) is below the threshold.
    expect(await personalisation.anchors('relax')).toEqual([]);
    await personalisation.rate(state({ movement: 0.25, brightness: 0.3 }), true);
    const [anchor] = await personalisation.anchors('relax');
    expect(anchor?.support).toBe(3);
    expect(anchor?.position.movement).toBeLessThan(0);
    await personalisation.removeFavourite(favourite.id);
    expect(await personalisation.anchors('relax')).toEqual([]);
  });

  it('a session visits an anchor only occasionally, pulling the lean towards it within bounds', async () => {
    const { clock, personalisation } = facade();
    await personalisation.addFavourite(state({ movement: 0.1 }));
    await personalisation.rate(state({ movement: 0.1 }), true);
    let visits = 0;
    for (let i = 0; i < 60; i++) {
      clock.now += 30 * MINUTE;
      const learned = await personalisation.bias('relax');
      const { id, bias } = await personalisation.startSession('relax');
      await personalisation.endSession(id, 'interruption'); // never a vote
      if (bias.lean.movement !== learned.lean.movement) {
        visits++;
        expect(bias.lean.movement).toBeLessThan(learned.lean.movement);
        expect(bias.lean.movement).toBeGreaterThanOrEqual(-1);
        // The narrowing, and so the exploration floor, is untouched.
        expect(bias.narrowing).toEqual(learned.narrowing);
      }
    }
    // About one session in four (60 / 4 = 15), never every one.
    expect(visits).toBeGreaterThan(60 / ANCHOR_VISIT_EVERY / 3);
    expect(visits).toBeLessThan((60 / ANCHOR_VISIT_EVERY) * 2);
  });

  it('a session visiting an anchor still evolves, and stays safe', async () => {
    const { clock, personalisation } = facade();
    await personalisation.addFavourite(state({ movement: 0.1, brightness: 0.2 }));
    await personalisation.rate(state({ movement: 0.1, brightness: 0.2 }), true);
    // The first session whose start visits the anchor.
    let visited: PreferenceBias | null = null;
    for (let i = 0; i < 40 && !visited; i++) {
      clock.now += MINUTE;
      const learned = await personalisation.bias('relax');
      const { bias } = await personalisation.startSession('relax');
      if (bias.lean.movement !== learned.lean.movement) visited = bias;
    }
    expect(visited).not.toBeNull();
    const { engine, context } = relax({}, 1, 180);
    if (visited) engine.setPreferenceBias(visited);
    engine.start();
    const rendered = await context.startRendering();
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
    // Not a static state: level and brightness keep moving over 30 s windows.
    const variation = variationOverTime(rendered, 30, { from: FADE_IN_SECONDS + 6 });
    expect(variation.centroidChangePerMinuteHz).toBeGreaterThan(5);
    expect(variation.levelChangePerMinuteDb).toBeGreaterThan(0.2);
  }, 120_000);
});

describe('favourites for the interface (handoff 5)', () => {
  it('keep a name, renamed or cleared, tidied and limited in length', async () => {
    const { personalisation } = facade();
    const saved = await personalisation.addFavourite(state({}), { name: '  Late   rain ' });
    expect(saved.name).toBe('Late rain');
    await personalisation.renameFavourite(saved.id, 'Rain, softer');
    expect((await personalisation.favourites())[0]?.name).toBe('Rain, softer');
    await personalisation.renameFavourite(saved.id, 'x'.repeat(200));
    expect((await personalisation.favourites())[0]?.name).toHaveLength(60);
    await personalisation.renameFavourite(saved.id, '   ');
    expect((await personalisation.favourites())[0]?.name).toBeUndefined();
    await personalisation.renameFavourite('no-such', 'ignored');
    expect(await personalisation.favourites()).toHaveLength(1);
  });

  it('keep the listener’s advanced overrides and apply only those', async () => {
    const { personalisation } = facade();
    const overrides = {
      layerLevels: { 'organic-noise': 0.2 },
      parameters: { 'harmonic-pad.brightness': 0.3 },
    };
    const saved = await personalisation.addFavourite(state({ movement: 0.3 }), { overrides });
    expect(saved.overrides).toEqual(overrides);
    const { engine } = relax({}, 9);
    const before = engine.getState();
    applyFavourite(engine, saved);
    const after = engine.getState();
    expect(after.layerLevels['organic-noise']).toBe(0.2);
    expect(after.parameters['harmonic-pad.brightness']).toBe(0.3);
    expect(after.macros.movement).toBe(0.3);
    // Everything not overridden stays as the Preset has it.
    expect(after.layerLevels['harmonic-pad']).toBe(before.layerLevels['harmonic-pad']);
    expect(after.parameters['organic-noise.brightness']).toBe(
      before.parameters['organic-noise.brightness'],
    );
  });

  it('names and overrides survive export and import', async () => {
    const { personalisation } = facade();
    await personalisation.addFavourite(state({}), {
      name: 'Evening',
      overrides: { layerLevels: { 'deep-drone': 0.5 }, parameters: {} },
    });
    const text = JSON.stringify(await personalisation.exportData());
    await personalisation.resetAll();
    expect((await personalisation.importData(text)).ok).toBe(true);
    const [back] = await personalisation.favourites();
    expect(back?.name).toBe('Evening');
    expect(back?.overrides?.layerLevels['deep-drone']).toBe(0.5);
    // A file with an unknown Parameter in its overrides is refused.
    const damaged = text.replace('"deep-drone":0.5', '"no-such-layer":0.5');
    expect((await personalisation.checkImport(damaged)).ok).toBe(false);
  });
});
