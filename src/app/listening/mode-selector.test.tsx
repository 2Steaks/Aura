/**
 * The Mode selector and desktop shortcuts through the whole App (ticket 02): selecting a Mode
 * reaches the engine through `setMode`, the selector follows the engine's snapshot, and the
 * keys never fire while typing.
 */
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

const radio = (name: string) => page.getByRole('radio', { name });

describe('Mode selector', () => {
  it('shows every Mode, the active one checked, each described by its character', async () => {
    await renderApp();
    // The categories, in the home screen's order (ADR 0023).
    for (const name of ['ADHD', 'Sleep', 'Focus', 'Relax']) {
      await expect.element(radio(name)).toBeVisible();
    }
    expect(
      page
        .getByRole('radio')
        .elements()
        .map((each) => each.textContent),
    ).toEqual(['ADHD', 'Sleep', 'Focus', 'Relax']);
    await expect.element(radio('Focus')).toBeChecked();
    await expect.element(radio('Relax')).toHaveAccessibleDescription(/Warm|warm|Rounded/);
  });

  it('a tap selects a Mode: the engine is asked, and the selector follows its snapshot', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await radio('Relax').click();
    expect(test.engine()?.callsTo('setMode')).toContainEqual(['relax', 'relax.flagship']);
    await expect.element(radio('Relax')).toBeChecked();
    await expect.element(radio('Focus')).not.toBeChecked();
    await expect
      .element(page.getByRole('region', { name: 'Now playing' }))
      .toMatchTextContent(/Relax/);
  });

  it('a Mode chosen before playing is the one the engine starts in, and is remembered', async () => {
    const test = await renderApp();
    await radio('Sleep').click();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.getState().mode).toBe('sleep');
    expect(test.services.settings.load().mode).toBe('sleep');
  });

  it('arrow keys move through the group, selecting as they go', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine() !== null);
    (radio('Focus').element() as HTMLElement).focus();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(radio('Relax')).toBeChecked();
    await expect.element(radio('Relax')).toHaveFocus();
    // Round the ends: right from the last is the first.
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(radio('ADHD')).toBeChecked();
    await userEvent.keyboard('{ArrowRight}');
    await expect.element(radio('Sleep')).toBeChecked();
  });
});

describe('desktop shortcuts', () => {
  it('number keys select Modes', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine() !== null);
    (document.activeElement as HTMLElement | null)?.blur();
    // In the order shown: ADHD, Sleep, Focus, Relax.
    await userEvent.keyboard('2');
    await expect.element(radio('Sleep')).toBeChecked();
    await userEvent.keyboard('4');
    await expect.element(radio('Relax')).toBeChecked();
    await userEvent.keyboard('1');
    await expect.element(radio('ADHD')).toBeChecked();
    expect(test.engine()?.callsTo('setMode')).toEqual(
      expect.arrayContaining([
        ['sleep', 'sleep.flagship'],
        ['relax', 'relax.flagship'],
        ['adhd', 'adhd.flagship'],
      ]),
    );
  });

  it('space plays and pauses, once per press', async () => {
    const test = await renderApp();
    (document.activeElement as HTMLElement | null)?.blur();
    await userEvent.keyboard(' ');
    await until(() => test.engine()?.getState().playing === true);
    await userEvent.keyboard(' ');
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeVisible();
    expect(test.engine()?.callsTo('start')).toHaveLength(1);
    expect(test.engine()?.callsTo('stop')).toHaveLength(1);
  });

  it('space on the focused play button acts once, not twice', async () => {
    const test = await renderApp();
    (page.getByRole('button', { name: 'Play' }).element() as HTMLElement).focus();
    await userEvent.keyboard(' ');
    await until(() => test.engine()?.getState().playing === true);
    await expect.element(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    expect(test.engine()?.callsTo('stop')).toHaveLength(0);
  });

  it('neither fires while typing in a text field', async () => {
    const test = await renderApp();
    const field = document.createElement('input');
    document.body.append(field);
    field.focus();
    await userEvent.keyboard(' 3');
    expect(field.value).toBe(' 3');
    expect(test.engine()).toBeNull();
    await expect.element(radio('Focus')).toBeChecked();
    field.remove();
  });
});
