/**
 * Ratings, the soundscape fingerprint and control adjustments (personalisation, handoff 4,
 * ticket 05). Fingerprints come from a real engine's read-only snapshot, so the test shows
 * what the facade learns from what was actually set.
 */
import { describe, expect, it } from 'vitest';
import { at, offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  type EngineSnapshot,
  type MacroId,
} from '../engine/index.ts';
import { createMemoryStore, createPersonalisation, fingerprintOf } from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);

/** A snapshot of an engine in `mode` with macros set (not playing: no render needed). */
function snapshot(macros: Partial<Record<MacroId, number>> = {}): EngineSnapshot {
  const engine = createEngine({ context: offlineContext(1), random: createRandomSource(7) });
  for (const [id, value] of Object.entries(macros)) engine.setMacro(id as MacroId, value);
  return engine.getState();
}

const facade = () => createPersonalisation({ store: createMemoryStore(), clock: () => NOW });

describe('soundscape fingerprint', () => {
  it('records the Mode, Seed and where each dimension sat', () => {
    const fingerprint = fingerprintOf(snapshot({ movement: 0.2, brightness: 0.8 }));
    expect(fingerprint).toMatchObject({ mode: 'deep-focus', seed: 7 });
    expect(fingerprint.position.movement).toBeCloseTo(-0.6, 9);
    expect(fingerprint.position.brightness).toBeCloseTo(0.6, 9);
    expect(fingerprint.position.intensity).toBe(0);
  });

  it('includes the preference lean in what was audible', () => {
    const engine = createEngine({ context: offlineContext(1) });
    engine.setPreferenceBias({
      lean: { intensity: 0, movement: -1, brightness: 0, density: 0 },
      narrowing: { intensity: 0, movement: 0, brightness: 0, density: 0 },
    });
    // The neutral Soundscape lets a full lean move the macro a quarter of its travel.
    expect(fingerprintOf(engine.getState()).position.movement).toBeCloseTo(-0.5, 9);
  });

  it('lists the texture sources sounding, by level', async () => {
    const context = offlineContext(6);
    const engine = createEngine({ context, random: createRandomSource(1) });
    let state: EngineSnapshot | null = null;
    at(context, 5, () => (state = engine.getState()));
    engine.start();
    await context.startRendering();
    const textures = state ? fingerprintOf(state).textures : {};
    // The neutral Soundscape: pink, brown and air noise, and glints, grains and resonances.
    expect(Object.keys(textures).sort()).toEqual(
      ['air', 'brown', 'glint', 'grain', 'pink', 'resonance'].sort(),
    );
    expect(textures.pink).toBeGreaterThan(textures.air ?? 1);
  });
});

describe('ratings and adjustments as signals', () => {
  it('repeated likes of low-movement soundscapes lean towards less movement', async () => {
    const personalisation = facade();
    for (let i = 0; i < 6; i++) await personalisation.rate(snapshot({ movement: 0.15 }), true);
    const { lean } = await personalisation.bias('deep-focus');
    expect(lean.movement).toBeLessThan(-0.2);
    // Dimensions that sat at the designed centre learn nothing.
    expect(lean.intensity).toBe(0);
  });

  it('a dislike leans away from what played', async () => {
    const personalisation = facade();
    for (let i = 0; i < 3; i++) await personalisation.rate(snapshot({ brightness: 0.9 }), false);
    expect((await personalisation.bias('deep-focus')).lean.brightness).toBeLessThan(0);
  });

  it('a like of the Mode as designed says nothing about which way to lean', async () => {
    const personalisation = facade();
    await personalisation.rate(snapshot(), true);
    const preference = await personalisation.preference('deep-focus');
    expect(preference.movement.evidence).toBe(0);
  });

  it('one adjustment shifts less than a consistent pattern, and less than a tap', async () => {
    const one = facade();
    await one.recordAdjustment('relax', 'intensity', 1);
    const pattern = facade();
    for (let i = 0; i < 5; i++) await pattern.recordAdjustment('relax', 'intensity', 1);
    const tap = facade();
    await tap.recordFeedback('relax', 'intensity', 1);
    const lean = async (p: ReturnType<typeof facade>) => (await p.bias('relax')).lean.intensity;
    expect(await lean(one)).toBeGreaterThan(0);
    expect(await lean(one)).toBeLessThan(await lean(pattern));
    expect(await lean(one)).toBeLessThan(await lean(tap));
  });

  it('explicit feedback wins when it conflicts with implicit signals', async () => {
    const personalisation = facade();
    // Implicit: adjustments and likes towards more movement…
    for (let i = 0; i < 3; i++) {
      await personalisation.recordAdjustment('deep-focus', 'movement', 1);
      await personalisation.rate(snapshot({ movement: 0.9 }), true);
    }
    // …explicit: as many taps for less.
    for (let i = 0; i < 3; i++) await personalisation.recordFeedback('deep-focus', 'movement', -1);
    expect((await personalisation.bias('deep-focus')).lean.movement).toBeLessThan(0);
  });
});
