/**
 * Your sound through the whole App (ticket 11): a seeded profile reads as plain summaries with
 * the signals behind them; learning, applying and strength go through the personalisation
 * interface (and reach the engine when they change what plays); a reset asks first and clears.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import type { TestServices } from '../testing/test-services.ts';

async function seeded(): Promise<TestServices> {
  const test = await renderApp({ settings: { mode: 'relax' } });
  const facade = await test.services.personalisation.open();
  for (let i = 0; i < 4; i++) await facade.recordFeedback('relax', 'movement', -1);
  await facade.recordAdjustment('relax', 'movement', -1);
  return test;
}

async function openProfile() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^Your sound/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Your sound' });
  await expect.element(dialog).toBeVisible();
  return dialog;
}

describe('Your sound', () => {
  it('a seeded profile reads in plain words, with the signals behind it', async () => {
    await seeded();
    const dialog = await openProfile();
    await dialog.getByRole('tab', { name: 'Relax' }).click();
    const movement = dialog.getByRole('article', { name: 'movement' });
    await expect.element(movement).toMatchTextContent(/Less movement in Relax/);
    await expect.element(movement).toMatchTextContent(/From 4 taps, 1 control adjustment\./);
    // Nothing learned for brightness: said plainly.
    await expect
      .element(dialog.getByRole('article', { name: 'brightness' }))
      .not.toMatchTextContent(/From /);
    // Another Mode's tab shows that Mode.
    await dialog.getByRole('tab', { name: 'Sleep' }).click();
    await expect
      .element(dialog.getByRole('tab', { name: 'Sleep' }))
      .toHaveAttribute('aria-selected', 'true');
  });

  it('turning learning off goes through the interface', async () => {
    const test = await seeded();
    const dialog = await openProfile();
    await dialog.getByRole('switch', { name: 'Learn from my listening' }).click();
    await expect
      .element(dialog.getByRole('switch', { name: 'Learn from my listening' }))
      .not.toBeChecked();
    expect((await test.services.personalisation.settings()).learning).toBe(false);
  });

  it('strength goes through the interface and reaches the engine in that Mode', async () => {
    const test = await seeded();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await until(() => (test.engine()?.callsTo('setPreferenceBias').length ?? 0) > 0);
    const full = await test.services.personalisation.bias('relax');
    const dialog = await openProfile();
    await dialog.getByRole('radio', { name: 'Gentle' }).click();
    await expect.element(dialog.getByRole('radio', { name: 'Gentle' })).toBeChecked();
    expect((await test.services.personalisation.settings()).strength).toBe(0.35);
    // The engine now plays the profile at that strength (evidence decays a hair meanwhile).
    await until(
      () =>
        Math.abs(
          (test.engine()?.getState().preferenceBias.lean.movement ?? 0) / full.lean.movement - 0.35,
        ) < 1e-4,
    );
  });

  it('reset asks first; Cancel keeps everything; Yes clears the Mode', async () => {
    const test = await seeded();
    const dialog = await openProfile();
    await dialog.getByRole('tab', { name: 'Relax' }).click();
    await dialog.getByRole('button', { name: 'Reset Relax' }).click();
    const confirm = dialog.getByRole('alertdialog', { name: 'Confirm reset' });
    await expect.element(confirm).toMatchTextContent(/can't be undone/);
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    expect((await test.services.personalisation.preference('relax')).movement.lean).toBeLessThan(0);

    await dialog.getByRole('button', { name: 'Reset Relax' }).click();
    await dialog.getByRole('button', { name: 'Yes, reset' }).click();
    await expect
      .element(dialog.getByRole('article', { name: 'movement' }))
      .not.toMatchTextContent(/From /);
    expect((await test.services.personalisation.preference('relax')).movement.lean).toBe(0);
  });
});
