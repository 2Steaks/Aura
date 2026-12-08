/**
 * Updating (local-first ticket 11, ADR 0017), against the production build: a new version
 * installs in the background and waits while sound plays; it is offered once paused, and
 * accepting reloads into it. Builds a second version into the e2e build mid-test.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { buildForTests, startHarness, stored, type Harness } from './preview.ts';

let harness: Harness;

before(async () => {
  harness = await startHarness();
});

after(async () => {
  await harness.close();
});

describe('updates', () => {
  it('wait while playing, and apply only when accepted while paused', async () => {
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    await page.goto(harness.url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const bundle = () =>
      page.evaluate(
        () => document.querySelector<HTMLScriptElement>('script[src*="assets/index-"]')?.src ?? '',
      );
    const before = await bundle();

    // Something of the listener's to keep through the update: a Mode, and a session.
    await page.getByRole('radio', { name: 'Relax' }).click();
    await page.getByRole('button', { name: 'Nature' }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();

    // A new version is published, and the open app finds it.
    await buildForTests(`e2e-${Date.now()}`);
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    });
    await page.waitForFunction(
      async () => (await navigator.serviceWorker.getRegistration())?.waiting !== null,
      null,
      { timeout: 15_000 },
    );

    // Playing: nothing is offered, nothing swapped.
    await page.waitForTimeout(500);
    assert.equal(await page.getByRole('complementary', { name: 'Update available' }).count(), 0);
    assert.equal(await bundle(), before);

    // Paused: offered; accepted: the page reloads into the new version. The update wait is
    // longer than the controls' auto-hide, so wake them first, as a listener would.
    await page.mouse.click(1, 1);
    await page.getByRole('button', { name: 'Pause' }).click();
    const prompt = page.getByRole('complementary', { name: 'Update available' });
    await prompt.waitFor();
    await Promise.all([
      page.waitForEvent('load', { timeout: 15_000 }),
      prompt.getByRole('button', { name: 'Update now' }).click(),
    ]);
    await page.getByRole('button', { name: 'Play' }).waitFor();
    assert.notEqual(await bundle(), before);
    // Nothing lost: the Mode and the session are still there.
    await page.getByRole('radio', { name: 'Relax', checked: true }).waitFor();
    const sessions = await stored<{ mode: string }>(page, 'sessions');
    assert.ok(sessions.some((session) => session.mode === 'relax'));
    await context.close();
  });
});
