/**
 * Session timer, recording and history through the whole App (ticket 06): the timer counts
 * listening time and respects its setting; play → time passes → stop records a session of the
 * right length; the rating prompt is optional and stores what it's given; the History screen
 * resumes, rates later and deletes.
 */
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { renderApp, until } from '../testing/render-app.tsx';
import type { TestServices } from '../testing/test-services.ts';

const MINUTE = 60_000;

async function listen(test: TestServices, ms: number) {
  await page.getByRole('button', { name: 'Play' }).click();
  await until(() => test.services.personalisation.sessionId() !== null);
  test.advance(ms);
  await page.getByRole('button', { name: 'Pause' }).click();
  await until(() => test.services.personalisation.sessionId() === null);
}

async function openHistory() {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: /^History/ }).click();
  await expect.element(page.getByRole('dialog', { name: 'History' })).toBeVisible();
}

describe('session timer', () => {
  it('shows listening time while playing, from when sound started', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(12 * MINUTE + 5_000);
    await expect
      .element(page.getByLabelText('Listening for 12 minutes'))
      .toMatchTextContent(/^12:0[5-9]$/);
  });

  it('is hidden when the setting is off', async () => {
    const test = await renderApp({ settings: { sessionTimerVisible: false } });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(5 * MINUTE);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(document.body.textContent).not.toContain('5:00');
  });
});

describe('session recording', () => {
  it('play, 25 minutes, stop: a session of that length in that Mode and Soundscape', async () => {
    const test = await renderApp({ settings: { mode: 'relax' } });
    await listen(test, 25 * MINUTE);
    const [session] = await test.services.personalisation.history();
    expect(session?.mode).toBe('relax');
    expect(session?.preset).toBe('relax.flagship');
    expect(session?.endReason).toBe('user-stop');
    expect(session?.durationMs).toBeGreaterThanOrEqual(25 * MINUTE);
    expect(session?.durationMs).toBeLessThan(25 * MINUTE + 5_000);
    expect(session?.fingerprint?.mode).toBe('relax');
  });

  it('the page going away ends the session as unexpected', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(3 * MINUTE);
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    await until(() => test.services.personalisation.sessionId() === null);
    const [session] = await test.services.personalisation.history();
    expect(session?.endReason).toBe('unexpected');
  });
});

describe('rating prompt', () => {
  it('after a session, an optional question; the answer is stored', async () => {
    const test = await renderApp();
    await listen(test, 20 * MINUTE);
    const prompt = page.getByRole('complementary', { name: 'Rate this session' });
    await expect.element(prompt).toBeVisible();
    // It never blocks: play still works with it showing.
    await expect.element(page.getByRole('button', { name: 'Play' })).toBeEnabled();
    await prompt.getByRole('button', { name: 'I liked it' }).click();
    await expect.element(prompt).not.toBeInTheDocument();
    await expect
      .poll(async () => (await test.services.personalisation.history())[0]?.rating)
      .toBe(true);
  });

  it('can be dismissed, and is never asked after a few seconds of listening', async () => {
    const test = await renderApp();
    await listen(test, 30_000);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(document.querySelector('[aria-label="Rate this session"]')).toBeNull();
    await listen(test, 10 * MINUTE);
    const prompt = page.getByRole('complementary', { name: 'Rate this session' });
    await prompt.getByRole('button', { name: 'No thanks' }).click();
    await expect.element(prompt).not.toBeInTheDocument();
    const [session] = await test.services.personalisation.history();
    expect(session?.rating).toBeNull();
  });
});

describe('History', () => {
  it('lists past sessions with when, Mode, length; rates later and deletes', async () => {
    const test = await renderApp();
    await listen(test, 15 * MINUTE);
    await page.getByRole('button', { name: 'No thanks' }).click();
    await openHistory();
    const dialog = page.getByRole('dialog', { name: 'History' });
    const entry = dialog.getByRole('listitem').first();
    await expect.element(entry).toMatchTextContent(/Deep Focus/);
    await expect.element(entry).toMatchTextContent(/15 minutes/);
    await entry.getByRole('button', { name: 'Not for me' }).click();
    await expect
      .element(entry.getByRole('button', { name: 'Not for me' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect((await test.services.personalisation.history())[0]?.rating).toBe(false);
    await entry.getByRole('button', { name: 'Delete' }).click();
    await expect.element(dialog).toMatchTextContent(/Nothing here yet/);
    expect(await test.services.personalisation.history()).toHaveLength(0);
  });

  it('resume plays the session’s Mode and Soundscape again', async () => {
    const test = await renderApp({ settings: { mode: 'sleep' } });
    await listen(test, 15 * MINUTE);
    await page.getByRole('button', { name: 'No thanks' }).click();
    await page.getByRole('radio', { name: 'Creative' }).click();
    await openHistory();
    await page
      .getByRole('dialog', { name: 'History' })
      .getByRole('button', { name: 'Resume' })
      .click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.engine()?.callsTo('setMode')).toContainEqual(['sleep', 'sleep.flagship']);
    expect(test.engine()?.getState().mode).toBe('sleep');
  });
});

describe('session checkpoints (local-first ticket 03)', () => {
  it('a hidden page checkpoints the session; a killed page is recovered at that checkpoint', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(7 * MINUTE);
    // The page is hidden (the screen locks, another app comes forward)…
    const visibility = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    if (visibility) delete (document as { visibilityState?: unknown }).visibilityState;
    await until(async () => {
      const [session] = await test.store.sessions();
      return session?.lastSeenAt !== undefined;
    });
    // …and then killed: no ending is ever written. The next start recovers it.
    test.advance(20 * MINUTE);
    const facade = await test.services.personalisation.open();
    await facade.recoverSessions();
    const [session] = await test.services.personalisation.history();
    expect(session?.endReason).toBe('unexpected');
    expect(session?.durationMs).toBeGreaterThanOrEqual(7 * MINUTE);
    expect(session?.durationMs).toBeLessThan(7 * MINUTE + 5_000);
  });
});

describe('interruptions and sessions (local-first ticket 07)', () => {
  it('the system cutting the sound ends the session as an interruption', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(4 * MINUTE);
    test.context.state = 'interrupted';
    await until(() => test.services.personalisation.sessionId() === null);
    const [session] = await test.services.personalisation.history();
    expect(session?.endReason).toBe('interruption');
  });
});

describe('a pause within the grace (refinement ticket 10)', () => {
  it('continues the same session: the timer resumes, and History records listening time', async () => {
    const test = await renderApp({ sessionGraceMs: 1500 });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    const id = test.services.personalisation.sessionId();
    test.advance(5 * MINUTE);
    await page.getByRole('button', { name: 'Pause' }).click();
    // A minute's pause on the clock, a moment in real time: still within the grace.
    test.advance(MINUTE);
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.engine()?.getState().playing === true);
    expect(test.services.personalisation.sessionId()).toBe(id);
    // The timer carries on from five minutes, not from zero, and skips the pause.
    await expect.element(page.getByLabelText(/^Listening for/)).toMatchTextContent(/^5:0\d$/);
    test.advance(3 * MINUTE);
    await page.getByRole('button', { name: 'Pause' }).click();
    // Now the grace runs out: the session ends, at eight minutes of listening.
    await until(() => test.services.personalisation.sessionId() === null, 4000);
    const sessions = await test.services.personalisation.history();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.durationMs).toBeGreaterThanOrEqual(8 * MINUTE);
    expect(sessions[0]?.durationMs).toBeLessThan(8 * MINUTE + 5_000);
    expect(sessions[0]?.endReason).toBe('user-stop');
  });

  it('a pause longer than the grace makes two sessions', async () => {
    const test = await renderApp({ sessionGraceMs: 300 });
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(3 * MINUTE);
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => test.services.personalisation.sessionId() === null);
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(2 * MINUTE);
    await page.getByRole('button', { name: 'Pause' }).click();
    await until(() => test.services.personalisation.sessionId() === null);
    expect(await test.services.personalisation.history()).toHaveLength(2);
  });

  it('a stop nobody asked for, with no timer run out, is an interruption, not the sleep timer', async () => {
    const test = await renderApp();
    await page.getByRole('button', { name: 'Play' }).click();
    await until(() => test.services.personalisation.sessionId() !== null);
    test.advance(3 * MINUTE);
    // Another tab started, or the headphones changed: the controller stopped the engine.
    test.services.audio.stop(2.5);
    await until(() => test.services.personalisation.sessionId() === null);
    const [session] = await test.services.personalisation.history();
    expect(session?.endReason).toBe('interruption');
  });
});
