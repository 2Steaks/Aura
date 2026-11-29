/**
 * The Colour control (Soft Noise) through the whole App: the slider appears only for a
 * Soundscape that declares one; moving it sets that Soundscape's colour Parameter as an override
 * within its range and remembers it; coming back to the Soundscape later puts it back.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import { colourControlFor, toParameter, toSlider } from './colour.ts';

const COLOUR = 'organic-noise.brightness';

async function playSoftNoise() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Soundscapes/ }).click();
  await page.getByRole('button', { name: 'Play Deep Focus: Soft Noise' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
}

describe('Colour (Soft Noise)', () => {
  it('appears only for Soft Noise, sets its colour within range, and is remembered', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    // The flagship has no Colour control.
    expect(page.getByRole('slider', { name: 'Colour' }).elements()).toHaveLength(0);

    await playSoftNoise();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    const slider = page.getByRole('slider', { name: 'Colour' });
    await expect.element(slider).toBeVisible();
    (slider.element() as HTMLElement).focus();
    await userEvent.keyboard('{End}');
    await until(() => test.engine()?.getState().overrides.parameters[COLOUR] === 0.54);
    expect(test.services.settings.load().colours['deep-focus.soft-noise']).toBe(1);

    // Away to the flagship (overrides clear with the Soundscape), then back: it returns.
    await page.getByRole('radio', { name: 'Creative' }).click();
    await until(() => test.engine()?.getState().mode === 'creative');
    expect(page.getByRole('slider', { name: 'Colour' }).elements()).toHaveLength(0);
    await playSoftNoise();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    await until(() => test.engine()?.getState().overrides.parameters[COLOUR] === 0.54);
  });

  it('maps its centre to the design and its ends to the checked range', () => {
    const control = colourControlFor('deep-focus.soft-noise');
    if (!control) throw new Error('No Colour control.');
    expect(toParameter(control, 0)).toBe(0.25);
    expect(toParameter(control, 0.5)).toBe(0.5);
    expect(toParameter(control, 1)).toBe(0.54);
    for (const slider of [0, 0.2, 0.5, 0.8, 1]) {
      expect(toSlider(control, toParameter(control, slider))).toBeCloseTo(slider, 9);
    }
  });

  it('untouched, leaves the colour to drift (no override)', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await playSoftNoise();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(test.engine()?.getState().overrides.parameters[COLOUR]).toBeUndefined();
  });
});
