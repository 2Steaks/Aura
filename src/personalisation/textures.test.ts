/** Texture weights and bans (personalisation, handoff 4, ticket 06), through the facade. */
import { describe, expect, it } from 'vitest';
import { TEXTURE_WEIGHT } from '../engine/index.ts';
import { createMemoryStore, createPersonalisation } from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);
const facade = () => createPersonalisation({ store: createMemoryStore(), clock: () => NOW });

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
