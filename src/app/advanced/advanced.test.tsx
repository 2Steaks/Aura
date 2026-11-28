/**
 * Sound design through the whole App (ticket 10): Layer levels, mutes and Parameters reach the
 * facade within their ranges; values are shown precisely, from the snapshot, so a macro moved
 * on the Listening view shows here too; overrides are marked and Return to Mode defaults hands
 * them back; a panel on a wide screen (remembered), a sheet on a phone; a favourite keeps them.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

afterEach(async () => {
  await page.viewport(1280, 800);
});

async function openPanel() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Sound design/ }).click();
  const panel = page.getByRole('dialog', { name: 'Sound design' });
  await expect.element(panel).toBeVisible();
  return panel;
}

async function playing(settings = {}) {
  const test = await renderApp({ settings });
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
  return test;
}

const focus = (name: string) =>
  (page.getByRole('slider', { name, exact: true }).element() as HTMLElement).focus();

describe('sound design', () => {
  it('changing a Layer level calls the facade, shown precisely in dB and marked', async () => {
    const test = await playing();
    const panel = await openPanel();
    focus('Harmonic pads level');
    await userEvent.keyboard('{End}');
    expect(test.engine()?.callsTo('setLayerLevel')).toContainEqual(['harmonic-pad', 1]);
    const slider = panel.getByRole('slider', { name: 'Harmonic pads level', exact: true });
    await expect.element(slider).toHaveAttribute('aria-valuetext', '0.0 dB');
    await expect.element(slider).toHaveAccessibleDescription('Changed from the design');
    await userEvent.keyboard('{Home}');
    await expect.element(slider).toHaveAttribute('aria-valuetext', 'off');
  });

  it('mute takes a Layer to silence, and unmute brings back its level', async () => {
    const test = await playing();
    const panel = await openPanel();
    const before = test.engine()?.getState().layerLevels['organic-noise'];
    await panel.getByRole('switch', { name: 'Mute Organic noise' }).click();
    expect(test.engine()?.getState().layerLevels['organic-noise']).toBe(0);
    await expect.element(panel.getByRole('switch', { name: 'Mute Organic noise' })).toBeChecked();
    await panel.getByRole('switch', { name: 'Mute Organic noise' }).click();
    expect(test.engine()?.getState().layerLevels['organic-noise']).toBe(before);
  });

  it('Parameters move within the ranges the engine reports', async () => {
    const test = await playing();
    await openPanel();
    focus('Deep drone and sub-bass sub-bass');
    await userEvent.keyboard('{End}');
    expect(test.engine()?.getState().parameters['deep-drone.sub']).toBe(1);
    await userEvent.keyboard('{Home}');
    expect(test.engine()?.getState().parameters['deep-drone.sub']).toBe(0);
    focus('Atmosphere stereo width');
    await userEvent.keyboard('{PageDown}');
    const width = test.engine()?.getState().parameters['atmospheric-foundation.width'] ?? -1;
    expect(width).toBeGreaterThanOrEqual(0);
    expect(width).toBeLessThan(0.8);
  });

  it('a macro moved on the Listening view shows in the panel, from the same snapshot', async () => {
    const test = await playing();
    await page.getByRole('button', { name: 'Sound controls' }).click();
    focus('Intensity');
    await userEvent.keyboard('{End}');
    await page.getByRole('button', { name: 'Sound controls' }).click();
    const panel = await openPanel();
    await expect
      .element(panel.getByRole('slider', { name: 'Intensity', exact: true }))
      .toHaveAttribute('aria-valuetext', '100%');
    // And a snapshot change alone (a Scene, a lean) shows without any control moving.
    const engine = test.engine();
    const state = engine?.getState();
    if (!engine || !state) throw new Error('No engine.');
    engine.push({ parameters: { ...state.parameters, 'harmonic-pad.brightness': 0.25 } });
    await expect
      .element(panel.getByRole('slider', { name: 'Harmonic pads brightness', exact: true }))
      .toHaveAttribute('aria-valuetext', '25%');
    engine.push({});
  });

  it('Return to Mode defaults resets overrides and macros, and clears the marking', async () => {
    const test = await playing();
    const panel = await openPanel();
    focus('Space');
    await userEvent.keyboard('{End}');
    focus('Organic noise level');
    await userEvent.keyboard('{Home}');
    const reset = panel.getByRole('button', { name: 'Return to Mode defaults' });
    await expect.element(reset).toBeEnabled();
    await reset.click();
    expect(test.engine()?.callsTo('resetOverrides')).toHaveLength(1);
    expect(test.engine()?.getState().overrides).toEqual({ layerLevels: {}, parameters: {} });
    expect(test.engine()?.getState().macros.space).toBe(0.5);
    await expect.element(reset).toBeDisabled();
    await expect
      .element(panel.getByRole('slider', { name: 'Organic noise level', exact: true }))
      .not.toHaveAccessibleDescription('Changed from the design');
  });

  it('is a side panel on a wide screen, remembered; a sheet on a phone', async () => {
    await page.viewport(1280, 800);
    const test = await renderApp();
    await openPanel();
    expect(test.services.settings.load().advancedOpen).toBe(true);
    const box = page
      .getByRole('dialog', { name: 'Sound design' })
      .element()
      .getBoundingClientRect();
    expect(box.right).toBeCloseTo(1280, 0);
    expect(box.height).toBeCloseTo(800, 0);

    await page.viewport(390, 844);
    await page.getByRole('button', { name: 'Close' }).click();
    await openPanel();
    const sheet = page
      .getByRole('dialog', { name: 'Sound design' })
      .element()
      .getBoundingClientRect();
    expect(sheet.width).toBeCloseTo(390, 0);
    expect(sheet.bottom).toBeCloseTo(844, 0);
  });

  it('opens again with the app on a wide screen when it was left open', async () => {
    await page.viewport(1280, 800);
    await renderApp({ settings: { advancedOpen: true } });
    await expect.element(page.getByRole('dialog', { name: 'Sound design' })).toBeVisible();
  });

  it('a favourite keeps the overrides, and starting it puts them back', async () => {
    const test = await playing({ mode: 'relax' });
    await openPanel();
    focus('Deep drone and sub-bass level');
    await userEvent.keyboard('{PageDown}');
    const level = test.engine()?.getState().layerLevels['deep-drone'];
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Save as favourite' }).click();
    await page
      .getByRole('dialog', { name: 'Save as favourite' })
      .getByRole('button', { name: 'Save' })
      .click();
    await expect
      .poll(async () => (await test.services.personalisation.favourites())[0]?.overrides)
      .toEqual({ layerLevels: { 'deep-drone': level }, parameters: {} });
    const before = test.engines.length;
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /^Favourites/ }).click();
    await page
      .getByRole('dialog', { name: 'Favourites' })
      .getByRole('button', { name: 'Play' })
      .click();
    await until(() => test.engines.length === before + 1);
    expect(test.engine()?.getState().overrides.layerLevels['deep-drone']).toBe(level);
  });
});
