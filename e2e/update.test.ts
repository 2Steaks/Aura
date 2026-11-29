/**
 * Updating (local-first ticket 11, ADR 0017), against the production build: a new version
 * installs in the background and waits while sound plays; it is offered once paused, and
 * accepting reloads into it. Builds a second version into dist/ mid-test, then restores it.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { build } from 'vite';
import { startHarness, type Harness } from './preview.ts';

let harness: Harness;

async function buildVersion(stamp: string): Promise<void> {
  process.env.AURA_BUILD = stamp;
  await build({ logLevel: 'silent' });
  delete process.env.AURA_BUILD;
}

before(async () => {
  harness = await startHarness();
});

after(async () => {
  await harness.close();
  // Leave dist/ as an ordinary build.
  await buildVersion('');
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

    await page.getByRole('button', { name: 'Play' }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();

    // A new version is published, and the open app finds it.
    await buildVersion(`e2e-${Date.now()}`);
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

    // Paused: offered; accepted: the page reloads into the new version.
    await page.getByRole('button', { name: 'Pause' }).click();
    const prompt = page.getByRole('complementary', { name: 'Update available' });
    await prompt.waitFor();
    await Promise.all([
      page.waitForEvent('load', { timeout: 15_000 }),
      prompt.getByRole('button', { name: 'Update now' }).click(),
    ]);
    await page.getByRole('button', { name: 'Play' }).waitFor();
    assert.notEqual(await bundle(), before);
    await context.close();
  });
});
