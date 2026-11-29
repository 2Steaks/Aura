/**
 * Accessibility (QA, handoff 7, ticket 09), through the whole App: axe finds no serious or
 * critical violation on the Listening view, with the sound controls open, in Sleep with a timer,
 * or on any screen; playback and Mode changes are announced; every control is at least
 * 44 × 44 px at iPhone size; and the system's reduced-motion setting reaches the visualisation.
 * Keyboard reach, names and contrast: settings.test.tsx and tokens.test.ts.
 */
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from './testing/render-app.tsx';

afterEach(async () => {
  await page.viewport(1280, 800);
});

async function serious(): Promise<string[]> {
  const results = await axe.run(document, { resultTypes: ['violations'] });
  return results.violations
    .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
    .map(
      (violation) =>
        `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
    );
}

const SCREENS = [
  /^Soundscapes/,
  /^Favourites/,
  /^Sound design/,
  /^Your sound/,
  /^History/,
  /^Settings/,
  /^Privacy & data/,
];

describe('accessibility', () => {
  it('axe: no serious or critical violations on any screen or key state', async () => {
    const test = await renderApp({ settings: { mode: 'sleep' } });
    expect(await serious()).toEqual([]);
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await page.getByRole('button', { name: /^Sleep timer/ }).click();
    expect(await serious()).toEqual([]);
    for (const screen of SCREENS) {
      await page.getByRole('button', { name: 'Menu' }).click();
      await page.getByRole('button', { name: screen }).click();
      await expect.element(page.getByRole('dialog')).toBeVisible();
      expect(await serious(), String(screen)).toEqual([]);
      await page.getByRole('button', { name: 'Close' }).click();
    }
  }, 60_000);

  it('announces playback and Mode changes through a live region', async () => {
    const test = await renderApp();
    const live = () => document.querySelector('[aria-live="polite"].visually-hidden')?.textContent;
    expect(live()).toBe('');
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await until(() => live() === 'Playing Deep Focus');
    await page.getByRole('radio', { name: 'Relax' }).click();
    await until(() => live() === 'Playing Relax');
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => live() === 'Paused, Relax');
  });

  it('every control is at least 44 × 44 px at iPhone size', async () => {
    await page.viewport(390, 844);
    await renderApp({ settings: { mode: 'sleep' } });
    await page.getByRole('button', { name: 'Sound controls' }).click();
    const small: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>(
      'button, [role="slider"], [role="switch"], select, input:not(.visually-hidden)',
    )) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) continue;
      if (box.height < 44 || box.width < 44) {
        small.push(
          `${element.getAttribute('aria-label') ?? element.textContent} ${box.width}×${box.height}`,
        );
      }
    }
    expect(small).toEqual([]);
  });

  it('the system’s reduced-motion setting reaches the visualisation', async () => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    await renderApp({ settings: { visualisation: 'full', reducedMotion: 'system' } });
    const layer = document.querySelector<HTMLElement>('[data-testid="visualisation"]');
    expect(layer?.dataset.reducedMotion).toBe(String(query));
  });
});
