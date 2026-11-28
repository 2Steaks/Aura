/**
 * Favourites through the whole App (ticket 09): save what's playing with a name; the list shows
 * it with the right values; Play starts a fresh engine set up with its Mode, Preset and macros
 * through the facade; rename and delete update the repository; the explorer offers saving the
 * Soundscape playing.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import type { TestServices } from '../testing/test-services.ts';

async function playIn(mode: 'relax' | 'sleep' | 'creative' | 'deep-focus') {
  const test = await renderApp({ settings: { mode } });
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.engine()?.getState().playing === true);
  return test;
}

async function saveAs(name: string) {
  await page.getByRole('button', { name: 'Save as favourite' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save as favourite' });
  await expect.element(dialog).toBeVisible();
  const field = dialog.getByLabelText('Name');
  await field.fill(name);
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect.element(dialog).not.toBeInTheDocument();
}

async function openFavourites() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Favourites/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Favourites' });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

const stored = async (test: TestServices) => test.services.personalisation.favourites();

describe('favourites', () => {
  it('save what is playing with a name; the list shows it', async () => {
    const test = await playIn('relax');
    await page.getByRole('button', { name: 'Sound controls' }).click();
    (page.getByRole('slider', { name: 'Movement' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{Home}');
    await saveAs('Slow evening');
    const [favourite] = await stored(test);
    expect(favourite).toMatchObject({
      name: 'Slow evening',
      mode: 'relax',
      preset: 'relax.flagship',
    });
    expect(favourite?.macros.movement).toBe(0);
    const dialog = await openFavourites();
    const entry = dialog.getByRole('listitem', { name: 'Slow evening' });
    await expect.element(entry).toMatchTextContent(/Relax/);
  });

  it('the name is suggested from the Mode when left as it is', async () => {
    const test = await playIn('sleep');
    await page.getByRole('button', { name: 'Save as favourite' }).click();
    const dialog = page.getByRole('dialog', { name: 'Save as favourite' });
    expect((dialog.getByLabelText('Name').element() as HTMLInputElement).value).toMatch(/^Sleep, /);
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect.poll(async () => (await stored(test))[0]?.name).toMatch(/^Sleep, /);
  });

  it('Play starts a fresh engine with its Mode, Preset and macros', async () => {
    const test = await playIn('relax');
    await page.getByRole('button', { name: 'Sound controls' }).click();
    (page.getByRole('slider', { name: 'Intensity' }).element() as HTMLElement).focus();
    await userEvent.keyboard('{End}');
    await saveAs('Full room');
    // Somewhere else now.
    await page.getByRole('radio', { name: 'Creative' }).click();
    const before = test.engines.length;
    const dialog = await openFavourites();
    await dialog.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engines.length === before + 1);
    const started = test.engine();
    expect(started?.callsTo('setMode')).toContainEqual(['relax', 'relax.flagship']);
    expect(started?.getState().macros.intensity).toBe(1);
    expect(started?.getState().playing).toBe(true);
    // A fresh Seed: familiar, never opening the same way.
    expect(started?.getState().seed).not.toBe(test.engines[before - 1]?.getState().seed);
    await expect.element(page.getByRole('radio', { name: 'Relax' })).toBeChecked();
  });

  it('rename and delete update the repository', async () => {
    const test = await playIn('deep-focus');
    await saveAs('First');
    const dialog = await openFavourites();
    await dialog.getByRole('button', { name: 'Rename' }).click();
    await dialog.getByLabelText('New name').fill('Morning desk');
    await dialog.getByRole('button', { name: 'Save name' }).click();
    await expect.element(dialog.getByRole('listitem', { name: 'Morning desk' })).toBeVisible();
    expect((await stored(test))[0]?.name).toBe('Morning desk');
    await dialog.getByRole('button', { name: 'Delete' }).click();
    await expect.element(dialog).toMatchTextContent(/No favourites yet/);
    expect(await stored(test)).toHaveLength(0);
  });

  it('the explorer offers saving the Soundscape playing, and marks favourites', async () => {
    const test = await playIn('relax');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /^Soundscapes/ }).click();
    const explorer = page.getByRole('dialog', { name: 'Soundscapes' });
    // Only the one playing can be saved: a favourite keeps what you hear.
    expect(explorer.getByRole('button', { name: 'Save as favourite' }).elements()).toHaveLength(1);
    await explorer.getByRole('button', { name: 'Save as favourite' }).click();
    const save = page.getByRole('dialog', { name: 'Save as favourite' });
    await save.getByRole('button', { name: 'Save' }).click();
    await expect.poll(async () => (await stored(test)).length).toBe(1);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /^Soundscapes/ }).click();
    await expect
      .element(page.getByRole('region', { name: 'Relax' }))
      .toMatchTextContent(/In favourites/);
  });
});
