/**
 * The chosen category's Soundscapes on the home screen (ADR 0023, soundscape-library ticket
 * 02): a tile each, the chosen one marked, a tap plays it. Nothing plays until a Soundscape is
 * chosen in the category, and a category offering none shows nothing to play (2026-12-07),
 * checked against the Soundscapes as they ship (`SOUNDSCAPES`).
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { PRESETS, SOUNDSCAPES, type ModeId } from '../../engine/index.ts';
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
    await expect.element(focus.getByRole('button', { name: 'Coloured noise' })).toBeVisible();
  });

  it('a tap plays that Soundscape and marks it', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await row('Focus').getByRole('button', { name: 'Coloured noise' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().preset).toBe('deep-focus.soft-noise');
    await expect
      .element(row('Focus').getByRole('button', { name: 'Coloured noise' }))
      .toHaveAttribute('aria-current', 'true');
    await expect
      .element(row('Focus').getByRole('button', { name: 'Steady and deep' }))
      .not.toHaveAttribute('aria-current');
  });

  it('as it ships: nothing to play or tune until a Soundscape is chosen; a tap plays it', async () => {
    const test = await renderApp({
      soundscapes: SOUNDSCAPES,
      settings: { mode: 'deep-focus', soundscapes: {} },
    });
    await expect.element(row('Focus')).toBeVisible();
    for (const name of ['Play', 'Sound controls', 'Save as favourite']) {
      expect(page.getByRole('button', { name }).elements(), name).toHaveLength(0);
    }
    // No flagship among the tiles: only what ships as a Soundscape.
    expect(row('Focus').getByRole('button').elements()).toHaveLength(
      SOUNDSCAPES.filter((each) => each.mode === 'deep-focus').length,
    );
    await row('Focus').getByRole('button', { name: 'Coloured noise' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().preset).toBe('deep-focus.soft-noise');
    expect(test.services.settings.load().soundscapes).toEqual({
      'deep-focus': 'deep-focus.soft-noise',
    });
    await expect.element(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  });

  it('as it ships: a category offering none shows nothing, and the keyboard can’t play there', async () => {
    const mode = (['adhd', 'sleep', 'deep-focus', 'relax'] as const).find(
      (each: ModeId) => !SOUNDSCAPES.some((preset) => preset.mode === each),
    );
    if (!mode) return;
    const names = { adhd: 'ADHD', sleep: 'Sleep', 'deep-focus': 'Focus', relax: 'Relax' } as const;
    const test = await renderApp({ soundscapes: SOUNDSCAPES, settings: { mode, soundscapes: {} } });
    await expect.element(page.getByRole('radio', { name: names[mode] })).toBeChecked();
    expect(page.getByRole('list', { name: /Soundscapes$/ }).elements()).toHaveLength(0);
    expect(page.getByRole('button', { name: 'Play' }).elements()).toHaveLength(0);
    expect(document.body.textContent).not.toContain('Sleep timer');
    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.keyboard(' ');
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(test.engine()).toBeNull();
  });

  it('switching while playing: to a category with its own choice cross-fades, to one without fades out', async () => {
    const test = await renderApp({
      soundscapes: SOUNDSCAPES,
      settings: { mode: 'relax', soundscapes: { 'deep-focus': 'deep-focus.soft-noise' } },
    });
    await row('Relax').getByRole('button', { name: 'Nature' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('radio', { name: 'Focus' }).click();
    await until(() => test.engine()?.getState().preset === 'deep-focus.soft-noise');
    expect(test.engine()?.getState().playing).toBe(true);
    await page.getByRole('radio', { name: 'Sleep' }).click();
    await until(() => test.engine()?.getState().playing === false);
    expect(test.engine()?.getState().preset).toBe('deep-focus.soft-noise');
  });

  it('steps aside while Sound controls are open, so the dock fits a phone', async () => {
    await renderApp({ settings: { mode: 'deep-focus' } });
    await expect.element(row('Focus')).toBeVisible();
    await page.getByRole('button', { name: 'Sound controls' }).click();
    expect(row('Focus').elements()).toHaveLength(0);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await expect.element(row('Focus')).toBeVisible();
  });

  it('changing category closes Sound controls, so the new category’s tiles show', async () => {
    await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Sound controls' }).click();
    expect(row('Focus').elements()).toHaveLength(0);
    await page.getByRole('radio', { name: 'Relax' }).click();
    await expect.element(row('Relax')).toBeVisible();
    await expect
      .element(page.getByRole('button', { name: 'Sound controls' }))
      .toHaveAttribute('aria-expanded', 'false');
  });
});
