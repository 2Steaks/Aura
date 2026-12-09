/** Texture weights and bans (personalisation, handoff 4, ticket 06), through the facade. */
import { describe, expect, it } from 'vitest';
import { NEUTRAL_PREFERENCE, TEXTURE_WEIGHT } from '../engine/index.ts';
import type { Favourite } from './favourites.ts';
import { createMemoryStore, createPersonalisation } from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);
const facade = () => createPersonalisation({ store: createMemoryStore(), clock: () => NOW });

const MACROS = {
  intensity: 0.5,
  movement: 0.5,
  brightness: 0.5,
  density: 0.5,
  space: 0.5,
  texture: 0.5,
} as const;

function favourite(id: string, signal?: boolean): Favourite {
  return {
    id,
    savedAt: NOW,
    mode: 'relax',
    preset: null,
    fingerprint: {
      mode: 'relax',
      seed: 1,
      position: { intensity: 0, movement: 0, brightness: 0, density: 0 },
      textures: { glint: 1 },
    },
    macros: MACROS,
    bias: NEUTRAL_PREFERENCE,
    ...(signal === undefined ? {} : { signal }),
  };
}

describe('texture weights and bans', () => {
  it('a new profile weights every texture as designed', async () => {
    const personalisation = facade();
    expect((await personalisation.bias('relax')).textures).toBeUndefined();
    expect((await personalisation.textures('relax')).glint).toMatchObject({
      weight: 1,
      banned: false,
    });
  });

  it('repeated "distracting" lowers the weight steadily, never below the floor', async () => {
    const personalisation = facade();
    const weights: number[] = [];
    for (let i = 0; i < 40; i++) {
      await personalisation.recordTextureDistracting('relax', 'glint');
      weights.push((await personalisation.textures('relax')).glint.weight);
    }
    for (let i = 1; i < weights.length; i++) expect(weights[i]).toBeLessThan(weights[i - 1] ?? 1);
    expect(weights.at(-1)).toBeGreaterThanOrEqual(TEXTURE_WEIGHT.floor);
    expect(weights.at(-1)).toBeLessThan(TEXTURE_WEIGHT.floor + 0.01);
    expect((await personalisation.bias('relax')).textures?.glint).toBeCloseTo(
      weights.at(-1) ?? 0,
      9,
    );
    // Only that Mode, only that texture.
    expect((await personalisation.textures('sleep')).glint.weight).toBe(1);
    expect((await personalisation.textures('relax')).grain.weight).toBe(1);
  });

  it('shows the same evidence it applies: an excluded session counts in neither', async () => {
    const personalisation = facade();
    const session = await personalisation.startSession('relax');
    await personalisation.recordTextureDistracting('relax', 'glint', session.id);
    expect((await personalisation.textures('relax')).glint.evidence).toBeGreaterThan(0);
    await personalisation.excludeSession(session.id);
    // The profile's display and the applied bias are one fold, so both forget it.
    expect((await personalisation.textures('relax')).glint.evidence).toBe(0);
    expect((await personalisation.bias('relax')).textures?.glint).toBeUndefined();
  });

  it('counts a favourite in both the display and the bias, and skips one saved learning-off', async () => {
    const store = createMemoryStore();
    await store.putFavourite(favourite('favourite-learned'));
    const personalisation = createPersonalisation({ store, clock: () => NOW });
    const learned = (await personalisation.textures('relax')).glint;
    expect(learned.evidence).toBeGreaterThan(0);
    expect((await personalisation.bias('relax')).textures?.glint).toBeGreaterThan(1);

    // A favourite saved with learning off is kept, but it is not evidence in either read.
    await store.putFavourite(favourite('favourite-unlearned', false));
    expect((await personalisation.textures('relax')).glint).toEqual(learned);
  });

  it('a ban gives zero, and lifting it restores the learned weight', async () => {
    const personalisation = facade();
    for (let i = 0; i < 3; i++) await personalisation.recordTextureDistracting('sleep', 'air');
    const learned = (await personalisation.textures('sleep')).air.weight;
    await personalisation.setTextureBanned('sleep', 'air', true);
    expect((await personalisation.textures('sleep')).air).toMatchObject({
      weight: 0,
      banned: true,
    });
    expect((await personalisation.bias('sleep')).textures?.air).toBe(0);
    await personalisation.setTextureBanned('sleep', 'air', false);
    expect((await personalisation.textures('sleep')).air).toMatchObject({
      weight: learned,
      banned: false,
    });
  });
});
