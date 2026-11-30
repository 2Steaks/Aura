/**
 * The chosen category's Soundscapes on the home screen (ADR 0023, soundscape-library ticket
 * 02): a tile each, the playing one marked, a tap plays it; a category with one shows none.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { PRESETS } from '../../engine/index.ts';
import { renderApp, until } from '../testing/render-app.tsx';

const row = (name: string) => page.getByRole('list', { name: `${name} Soundscapes` });

describe('the Soundscape row', () => {
  it('shows the chosen category’s Soundscapes, the flagship marked before anything plays', async () => {
    await renderApp({ settings: { mode: 'deep-focus' } });
    const focus = row('Focus');
    await expect.element(focus).toBeVisible();
    const tiles = focus.getByRole('button');
    expect(tiles.elements()).toHaveLength(
      PRESETS.filter((each) => each.mode === 'deep-focus').length,
    );
    await expect
      .element(focus.getByRole('button', { name: 'Steady and deep' }))
      .toHaveAttribute('aria-current', 'true');
    await expect.element(focus.getByRole('button', { name: 'Soft Noise' })).toBeVisible();
  });

  it('a tap plays that Soundscape and marks it', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await row('Focus').getByRole('button', { name: 'Soft Noise' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().preset).toBe('deep-focus.soft-noise');
    await expect
      .element(row('Focus').getByRole('button', { name: 'Soft Noise' }))
      .toHaveAttribute('aria-current', 'true');
    await expect
      .element(row('Focus').getByRole('button', { name: 'Steady and deep' }))
      .not.toHaveAttribute('aria-current');
  });

  it('follows the category, and shows none for a category with one Soundscape', async () => {
    await renderApp({ settings: { mode: 'deep-focus' } });
    const single = (['adhd', 'sleep', 'relax'] as const).find(
      (mode) => PRESETS.filter((each) => each.mode === mode).length === 1,
    );
    const names = { adhd: 'ADHD', sleep: 'Sleep', relax: 'Relax' } as const;
    if (single) {
      await page.getByRole('radio', { name: names[single] }).click();
      await expect.element(page.getByRole('radio', { name: names[single] })).toBeChecked();
      expect(page.getByRole('list', { name: /Soundscapes$/ }).elements()).toHaveLength(0);
    }
  });

  it('steps aside while Sound controls are open, so the dock fits a phone', async () => {
    await renderApp({ settings: { mode: 'deep-focus' } });
    await expect.element(row('Focus')).toBeVisible();
    await page.getByRole('button', { name: 'Sound controls' }).click();
    expect(row('Focus').elements()).toHaveLength(0);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await expect.element(row('Focus')).toBeVisible();
  });
});
