/**
 * The Soundscape explorer through the whole App (ticket 08): it lists the curated Presets from
 * the sound-design catalogue, grouped by Mode, with character and Scenes; choosing one calls
 * the facade with its id and the Listening view follows the snapshot.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { MODE_DEFINITIONS, PRESETS } from '../../engine/index.ts';
import { renderApp, until } from '../testing/render-app.tsx';
import { MODE_COPY } from '../copy.ts';

async function openExplorer() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Soundscapes/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Soundscapes' });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

describe('Soundscape explorer', () => {
  it('lists every curated Preset, grouped by Mode, with character and Scenes', async () => {
    await renderApp();
    const dialog = await openExplorer();
    for (const name of ['Focus', 'Relax', 'Sleep', 'ADHD']) {
      await expect.element(dialog.getByRole('region', { name })).toBeVisible();
    }
    expect(dialog.getByRole('listitem').elements()).toHaveLength(PRESETS.length);
    const relax = dialog.getByRole('region', { name: 'Relax' });
    await expect.element(relax).toMatchTextContent(/Warm ninths and sixths/);
    for (const scene of MODE_DEFINITIONS.relax.scenes) {
      await expect.element(relax).toMatchTextContent(new RegExp(scene.name));
    }
    // A Preset with its own Scenes lists those, not the Mode's.
    const softNoise = dialog.getByRole('listitem').filter({ hasText: 'Soft Noise' });
    await expect
      .element(softNoise)
      .toMatchTextContent(/Moves through Middle, Darker, Lighter, Slow swell/);
  });

  it('choosing a Preset plays it through the facade, and the view follows', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    const dialog = await openExplorer();
    await dialog.getByRole('button', { name: `Play Relax: ${MODE_COPY.relax.tagline}` }).click();
    expect(test.engine()?.callsTo('setMode')).toContainEqual(['relax', 'relax.flagship']);
    await expect
      .element(dialog.getByRole('button', { name: `Play Relax: ${MODE_COPY.relax.tagline}` }))
      .toHaveAttribute('aria-current', 'true');
    await expect.element(page.getByRole('radio', { name: 'Relax' })).toBeChecked();
  });

  it('choosing one while paused starts the sound in it', async () => {
    const test = await renderApp();
    const dialog = await openExplorer();
    await dialog.getByRole('button', { name: `Play Sleep: ${MODE_COPY.sleep.tagline}` }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().preset).toBe('sleep.flagship');
  });
});

describe('previewing a Soundscape (refinement ticket 13)', () => {
  it('cross-fades in without becoming the choice; leaving goes back', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    const before = test.engine()?.getState().preset ?? null;
    const dialog = await openExplorer();
    await dialog
      .getByRole('button', { name: /^Preview Relax/ })
      .first()
      .click();
    const engine = test.engine();
    expect(engine?.getState().mode).toBe('relax');
    await expect.element(dialog.getByRole('group', { name: 'Previewing' })).toBeVisible();
    // Not the choice: the stored Mode is still Deep Focus.
    expect(test.services.settings.load().mode).toBe('deep-focus');
    await page.getByRole('button', { name: 'Close' }).click();
    await until(() => engine?.getState().mode === 'deep-focus');
    expect(engine?.callsTo('setMode').at(-1)).toEqual(
      before === null ? ['deep-focus'] : ['deep-focus', before],
    );
    await expect.element(page.getByRole('radio', { name: 'Focus' })).toBeChecked();
  });

  it('Keep makes it the choice; Go back returns', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    const dialog = await openExplorer();
    await dialog
      .getByRole('button', { name: /^Preview Relax/ })
      .first()
      .click();
    await dialog.getByRole('button', { name: 'Go back' }).click();
    expect(test.engine()?.getState().mode).toBe('deep-focus');
    await dialog
      .getByRole('button', { name: /^Preview Sleep/ })
      .first()
      .click();
    await dialog.getByRole('button', { name: 'Keep' }).click();
    expect(test.services.settings.load().mode).toBe('sleep');
    await page.getByRole('button', { name: 'Close' }).click();
    // Kept: closing doesn't go back.
    await expect.element(page.getByRole('radio', { name: 'Sleep' })).toBeChecked();
    expect(test.engine()?.getState().mode).toBe('sleep');
  });

  it('only offers a preview while sound plays', async () => {
    await renderApp();
    const dialog = await openExplorer();
    expect(dialog.getByRole('button', { name: /^Preview/ }).elements()).toHaveLength(0);
  });
});
