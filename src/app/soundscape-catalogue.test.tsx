/**
 * The Soundscape catalogue (architecture review, candidate 1): the engine and the view are
 * built from the same Preset list. A custom list reaches the tiles, the name, the controls and
 * the engine's selection, not just the offered row.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { PRESETS, type ModePreset } from '../engine/index.ts';
import { renderApp, until } from './testing/render-app.tsx';

const SOFT_NOISE = PRESETS.find((each) => each.id === 'deep-focus.soft-noise');
if (!SOFT_NOISE) throw new Error('The catalogue lost Coloured noise.');

/** A Preset the app was not built with: only its name and controls differ. */
const CUSTOM: ModePreset = {
  ...SOFT_NOISE,
  id: 'deep-focus.custom',
  name: 'Custom',
  controls: ['colour'],
};

describe('the Soundscape catalogue', () => {
  it('uses the engine’s own Preset list for tiles, names, controls and selection', async () => {
    const test = await renderApp({
      presets: [...PRESETS, CUSTOM],
      soundscapes: [CUSTOM],
      settings: {
        mode: 'deep-focus',
        soundscapes: { 'deep-focus': 'deep-focus.custom' },
      },
    });

    // The name comes from the same record the engine was given, not a global lookup.
    await expect
      .element(page.getByRole('region', { name: 'Now playing' }))
      .toMatchTextContent(/Custom/);
    // Only the offered Preset is a tile, and it is the custom one.
    await expect
      .element(
        page
          .getByRole('list', { name: 'Focus Soundscapes' })
          .getByRole('button', { name: 'Custom' }),
      )
      .toBeVisible();

    await page.getByRole('button', { name: 'Sound controls' }).click();
    // Its own controls: a Colour slider, and none of the macros it does not show.
    await expect.element(page.getByRole('slider', { name: 'Colour' })).toBeVisible();
    expect(page.getByRole('slider', { name: 'Intensity' }).elements()).toHaveLength(0);

    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().preset === 'deep-focus.custom');
  });
});
