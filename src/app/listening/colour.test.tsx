/**
 * The Colour control (Coloured noise) through the whole App: the slider appears only for a
 * Soundscape that declares one; moving it sets that Soundscape's colour Parameter as an override
 * within its range and remembers it; coming back to the Soundscape later puts it back.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import { SOUNDSCAPE_CATALOGUE } from '../soundscape-catalogue.ts';
import { colourControlFor, toParameter, toSlider } from './colour.ts';

const COLOUR = 'organic-noise.brightness';
const LOW = 'organic-noise.low';

async function playSoftNoise() {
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
}

describe('Colour (Coloured noise)', () => {
  it('appears only for Coloured noise, sets its colour within range, and is remembered', async () => {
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
    await until(() => test.engine()?.getState().overrides.parameters[COLOUR] === 0.75);
    expect(test.services.settings.load().colours['deep-focus.soft-noise']).toBe(1);

    // Away to the flagship (overrides clear with the Soundscape), then back: it returns.
    await page.getByRole('radio', { name: 'Relax' }).click();
    await until(() => test.engine()?.getState().mode === 'relax');
    expect(page.getByRole('slider', { name: 'Colour' }).elements()).toHaveLength(0);
    await playSoftNoise();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    await until(() => test.engine()?.getState().overrides.parameters[COLOUR] === 0.75);
  });

  it('maps its centre to the design and its ends to the checked range', () => {
    const control = colourControlFor(SOUNDSCAPE_CATALOGUE.byId('deep-focus.soft-noise'));
    if (!control) throw new Error('No Colour control.');
    expect(toParameter(control, 0)).toBe(0);
    expect(toParameter(control, 0.5)).toBe(0.5);
    expect(toParameter(control, 1)).toBe(0.75);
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

  it('is a field for Coloured noise: down it, how much of the low band; both remembered', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await playSoftNoise();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    const depth = page.getByRole('slider', { name: 'Depth' });
    (depth.element() as HTMLElement).focus();
    await userEvent.keyboard('{Home}');
    await until(() => test.engine()?.getState().overrides.parameters[LOW] === 0);
    expect(test.services.settings.load().depths['deep-focus.soft-noise']).toBe(0);
  });

  it('a drag across the field sets both axes, and saves where it ends', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await playSoftNoise();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    const pad = document.querySelector<HTMLElement>('[data-testid="colour-field"]');
    if (!pad) throw new Error('No Colour field.');
    const box = pad.getBoundingClientRect();
    const fire = (type: string, fx: number, fy: number) =>
      pad.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          pointerId: 7,
          button: 0,
          buttons: 1,
          clientX: box.left + box.width * fx,
          clientY: box.top + box.height * fy,
          pointerType: 'touch',
        }),
      );
    fire('pointerdown', 0.5, 0.5);
    for (const [fx, fy] of [
      [0.7, 0.4],
      [0.9, 0.2],
      [1, 0],
    ] as const) {
      fire('pointermove', fx, fy);
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    fire('pointerup', 1, 0);
    // Top right: the brightest colour, the least of the low band.
    await until(() => test.engine()?.getState().overrides.parameters[COLOUR] === 0.75);
    await until(() => test.engine()?.getState().overrides.parameters[LOW] === 0);
    const saved = test.services.settings.load();
    expect(saved.colours['deep-focus.soft-noise']).toBe(1);
    expect(saved.depths['deep-focus.soft-noise']).toBe(0);
  });
});
