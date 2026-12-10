/**
 * Backgrounding (handoff 6, local-first ticket 09), with a clock the test moves: the context is
 * suspended once a stop's fade has finished, never while playing; a sleep timer whose deadline
 * passes while the page is frozen ends playback when the page wakes, and the session is
 * recorded as ending at the deadline. Hidden pages checkpoint the session (sessions.test.tsx).
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from './testing/render-app.tsx';

const MINUTE = 60_000;

describe('power when idle', () => {
  it('suspends the context once the stop has faded, never while playing, and resumes on play', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(test.context.suspensions).toBe(0);
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => test.context.suspensions === 1);
    expect(test.context.state).toBe('suspended');
    // Play again: the context runs again and the sound fades in; never reported as interrupted.
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.audio.getState().playback === 'playing');
    expect(test.context.state).toBe('running');
    expect(test.services.audio.getState().problem).toBeNull();
  });
});

describe('a sleep timer while frozen', () => {
  it('ends playback on waking and records the session as ending at the deadline', async () => {
    const test = await renderApp({ settings: { mode: 'sleep', sleepTimerMinutes: 30 } });
    await page.getByRole('button', { name: /^Sleep timer/ }).click();
    await until(() => test.services.personalisation.session.id() !== null);
    const deadline = test.services.audio.getState().sleepDeadline;
    expect(deadline).not.toBeNull();
    // The page was frozen for two hours: the audio clock stood still, so the engine's own
    // timer never ran out. On waking, the wall-clock deadline has long passed.
    test.advance(120 * MINUTE);
    await until(() => test.services.personalisation.session.id() === null);
    expect(test.engine()?.getState().playing).toBe(false);
    const [session] = await test.services.personalisation.history();
    expect(session?.endReason).toBe('sleep-timer');
    expect(session?.endedAt).toBe(deadline);
    expect(session?.durationMs).toBeLessThanOrEqual(30 * MINUTE + 1000);
  });

  it('a cancelled timer no longer ends anything', async () => {
    const test = await renderApp({ settings: { mode: 'sleep', sleepTimerMinutes: 30 } });
    await page.getByRole('button', { name: /^Sleep timer/ }).click();
    await until(() => test.engine()?.getState().playing === true);
    await page.getByRole('button', { name: 'Cancel timer' }).click();
    expect(test.services.audio.getState().sleepDeadline).toBeNull();
    test.advance(120 * MINUTE);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(test.engine()?.getState().playing).toBe(true);
  });
});
