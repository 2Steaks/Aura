/**
 * Each Soundscape's own controls (ADR 0023, soundscape-library ticket 01) through the whole App:
 * Sound controls shows the playing Soundscape's list and nothing else, and what a Soundscape
 * doesn't show doesn't play: Nature is silenced, the beat isn't set, hidden macros sit as designed.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import type { TestServices } from '../testing/test-services.ts';

const NATURE = { on: true, x: 0.2, y: 0.8, level: 0.6 };

type Settings = NonNullable<Parameters<typeof renderApp>[0]>['settings'];

async function playFlagship(settings: Settings = {}) {
  const test = await renderApp({ settings: { mode: 'deep-focus', ...settings } });
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
  await page.getByRole('button', { name: 'Sound controls' }).click();
  return test;
}

async function playSoftNoise(test: TestServices) {
  // From the Soundscape row, which shows the Mode's own and steps aside while the controls are
  // open: in Focus, with the controls closed, then as they were.
  const controls = page.getByRole('button', { name: 'Sound controls' });
  const open = controls.element().getAttribute('aria-expanded') === 'true';
  if (open) await controls.click();
  await page.getByRole('radio', { name: 'Focus' }).click();
  await page
    .getByRole('list', { name: 'Focus Soundscapes' })
    .getByRole('button', { name: 'Coloured noise' })
    .click();
  if (open) await controls.click();
  await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
}

const sliders = () =>
  page
    .getByRole('slider')
    .elements()
    .map((each) => each.getAttribute('aria-label') ?? each.textContent);
const has = (role: 'slider' | 'switch', name: string) =>
  page.getByRole(role, { name, exact: true }).elements().length > 0;

describe('a Soundscape’s own controls', () => {
  it('a music Soundscape shows the macros and the beat, no Nature', async () => {
    await playFlagship();
    for (const name of ['Intensity', 'Texture', 'Movement', 'Volume']) {
      expect(has('slider', name), name).toBe(true);
    }
    expect(has('switch', 'Beat')).toBe(true);
    expect(page.getByRole('group', { name: 'Nature blend' }).query()).toBeNull();
    expect(has('slider', 'Colour')).toBe(false);
  });

  it('Coloured noise shows only its Colour, with volume', async () => {
    const test = await playFlagship();
    await playSoftNoise(test);
    await expect.element(page.getByRole('slider', { name: 'Colour' })).toBeVisible();
    for (const name of ['Intensity', 'Texture', 'Movement']) {
      expect(has('slider', name), `${name} in ${sliders().join(', ')}`).toBe(false);
    }
    expect(has('slider', 'Volume')).toBe(true);
    expect(has('switch', 'Beat')).toBe(false);
    expect(page.getByRole('group', { name: 'Nature blend' }).query()).toBeNull();
  });

  it('plays the blend only in a Nature Soundscape, and silences it again after', async () => {
    const test = await playFlagship({ nature: NATURE });
    const blend = { x: NATURE.x, y: NATURE.y, level: NATURE.level };
    await until(() => test.engine()?.callsTo('setNature').length !== 0);
    expect(test.engine()?.callsTo('setNature').at(-1)).toEqual([null]);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await page.getByRole('radio', { name: 'Relax' }).click();
    await page
      .getByRole('list', { name: 'Relax Soundscapes' })
      .getByRole('button', { name: 'Nature' })
      .click();
    await until(() => test.engine()?.getState().preset === 'relax.nature');
    await until(() => test.engine()?.callsTo('setNature').at(-1)?.[0] !== null);
    expect(test.engine()?.callsTo('setNature').at(-1)).toEqual([blend]);
    await page.getByRole('radio', { name: 'Sleep' }).click();
    await until(() => test.engine()?.getState().mode === 'sleep');
    await until(() => test.engine()?.callsTo('setNature').at(-1)?.[0] === null);
    // The listener's setting is untouched throughout.
    expect(test.services.settings.load().nature).toEqual(NATURE);
  });

  it('plays a hidden macro as designed, and puts the listener’s back after', async () => {
    const test = await playFlagship({ macros: { 'deep-focus': { intensity: 0.9 } } });
    await until(() => test.engine()?.getState().macros.intensity === 0.9);
    await playSoftNoise(test);
    await until(() => test.engine()?.getState().macros.intensity === 0.5);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await page
      .getByRole('list', { name: 'Focus Soundscapes' })
      .getByRole('button', { name: 'Steady and deep' })
      .click();
    await until(() => test.engine()?.getState().preset === 'deep-focus.flagship');
    await until(() => test.engine()?.getState().macros.intensity === 0.9);
  });
});
