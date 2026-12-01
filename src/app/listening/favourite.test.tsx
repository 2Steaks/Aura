/**
 * Save as favourite on the Listening view (ticket 09; one tap since refinement ticket 13): what's
 * playing is kept in one tap, named from the Mode and time, with the listener's controls.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

async function playIn(mode: 'relax' | 'sleep') {
  const test = await renderApp({ settings: { mode } });
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
  return test;
}

describe('save as favourite', () => {
  it('one tap saves, named from the Mode, and says so', async () => {
    const test = await playIn('sleep');
    await page.getByRole('button', { name: 'Save as favourite' }).click();
    await expect
      .poll(async () => (await test.services.personalisation.favourites())[0]?.name)
      .toMatch(/^Sleep, /);
    await expect.element(page.getByText(/^Saved to Favourites as “Sleep, /)).toBeVisible();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('keeps the Mode, Soundscape and controls playing', async () => {
    const test = await playIn('relax');
    await page.getByRole('button', { name: 'Sound controls' }).click();
    (page.getByRole('slider', { name: 'Movement' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{Home}');
    await page.getByRole('button', { name: 'Save as favourite' }).click();
    await expect.element(page.getByText(/^Saved to Favourites as/)).toBeVisible();
    const [favourite] = await test.services.personalisation.favourites();
    expect(favourite).toMatchObject({ mode: 'relax', preset: 'relax.flagship' });
    expect(favourite?.macros.movement).toBe(0);
  });
});
