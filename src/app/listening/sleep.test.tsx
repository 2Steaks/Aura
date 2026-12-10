/**
 * The Sleep Mode experience through the whole App (ticket 07): the timer lives on the Listening
 * view in Sleep only, starts with the Settings default and wind-down through the facade, shows
 * the time left from the snapshot, extends and cancels; the timer's end closes the session as
 * `sleep-timer`; Sleep hides the controls sooner.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';

const controls = () => document.querySelector('[data-idle]')?.getAttribute('data-idle');

describe('Sleep Mode', () => {
  it('shows the sleep timer only in Sleep', async () => {
    await renderApp({ settings: { mode: 'relax' } });
    await expect.element(page.getByRole('radio', { name: 'Relax' })).toBeChecked();
    expect(document.body.textContent).not.toContain('Sleep timer');
    await page.getByRole('radio', { name: 'Sleep' }).click();
    await expect.element(page.getByRole('button', { name: /^Sleep timer/ })).toBeVisible();
  });

  it('one tap starts the default timer and wind-down, and the sound', async () => {
    const test = await renderApp({
      settings: { mode: 'sleep', sleepTimerMinutes: 30, sleepFadeMinutes: 4 },
    });
    await page.getByRole('button', { name: 'Sleep timer · 30 minutes' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.callsTo('setSleepTimer')).toEqual([[1800, 240]]);
    await expect.element(page.getByRole('group', { name: 'Sleep timer' })).toBeVisible();
  });

  it('shows the time left from the snapshot; extends and cancels through the facade', async () => {
    const test = await renderApp({ settings: { mode: 'sleep' } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: /^Sleep timer/ }).click();
    const engine = test.engine();
    const timer = engine?.getState().sleepTimer;
    if (!engine || !timer) throw new Error('No timer.');
    engine.push({ sleepTimer: { ...timer, remaining: 41 * 60 + 7 } });
    const group = page.getByRole('group', { name: 'Sleep timer' });
    await expect.element(group).toMatchTextContent(/Ends in\s*41:07/);
    engine.push({ sleepTimer: { ...timer, remaining: 150, progress: 0.4 } });
    await expect.element(group).toMatchTextContent(/Winding down\s*2:30/);
    engine.push({});

    await group.getByRole('button', { name: '+15 min' }).click();
    expect(engine.callsTo('extendSleepTimer')).toEqual([[900]]);
    await group.getByRole('button', { name: 'Cancel timer' }).click();
    expect(engine.callsTo('cancelSleepTimer')).toHaveLength(1);
    await expect.element(page.getByRole('button', { name: /^Sleep timer/ })).toBeVisible();
  });

  it('the timer ending the sound closes the session as sleep-timer', async () => {
    const test = await renderApp({ settings: { mode: 'sleep' } });
    await page.getByRole('button', { name: /^Sleep timer/ }).click();
    await until(() => test.services.personalisation.session.id() !== null);
    test.advance(45 * 60_000);
    // The engine stops itself at the timer's end.
    test.engine()?.push({ playing: false, sleepTimer: null });
    await until(() => test.services.personalisation.session.id() === null);
    const [session] = await test.services.personalisation.history();
    expect(session?.endReason).toBe('sleep-timer');
  });

  it('hides the controls sooner than other Modes', async () => {
    const test = await renderApp({ settings: { mode: 'sleep', autoHideSeconds: 6 } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    (document.activeElement as HTMLElement | null)?.blur();
    // Half the delay in Sleep: fading by 3.5 s, where other Modes wait 6.
    await until(() => controls() === 'fading', 3500);
  }, 10_000);

  it('the defaults are set in Settings and kept', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /^Settings/ }).click();
    await page.getByLabelText('Sleep timer').selectOptions('90');
    await page.getByLabelText('Wind-down').selectOptions('5');
    expect(test.services.settings.load()).toMatchObject({
      sleepTimerMinutes: 90,
      sleepFadeMinutes: 5,
    });
  });
});

describe('a timer in every Mode (refinement ticket 10)', () => {
  it('is two taps from the main view: Sound controls, then Timer', async () => {
    const test = await renderApp({ settings: { mode: 'deep-focus', sleepTimerMinutes: 60 } });
    await page.getByRole('button', { name: 'Sound controls' }).click();
    await page.getByRole('button', { name: 'Timer · 1 hour' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.callsTo('setSleepTimer')[0]?.[0]).toBe(3600);
    await expect.element(page.getByRole('group', { name: 'Timer' })).toBeVisible();
  });
});
