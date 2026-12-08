/**
 * The tracer (QA, handoff 7, ticket 02), in Chromium, Firefox and WebKit against the e2e build:
 * play from a tap makes sound, as the snapshot and the button both say; pause fades to stopped;
 * twenty rapid play/pause cycles leave the button and the engine agreeing, with no console
 * errors; and nothing is ever requested from another origin.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  ENGINES,
  guardNetwork,
  hookState,
  installed,
  outputRms,
  startHarness,
  tap,
  type Harness,
} from './preview.ts';

for (const engine of ENGINES) {
  describe(
    `playback (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
      });
      after(async () => {
        await harness.close();
      });

      it('play makes sound; pause fades to stopped; the button follows', async () => {
        const page = await harness.browser.newPage();
        const checkNetwork = guardNetwork(page, harness.url);
        await page.goto(harness.url);
        await tap(harness, page.getByRole('button', { name: 'Coloured noise' }));
        await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15_000 });
        await page.waitForFunction(
          () =>
            (window as { __aura?: { state(): { playback: string } } }).__aura?.state().playback ===
            'playing',
          null,
          { timeout: 15_000 },
        );
        // Past the fade-in, the output is clearly sounding.
        await page.waitForTimeout(4000);
        assert.ok((await outputRms(page)) > -60, 'expected sound');
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        await page.getByRole('button', { name: 'Play' }).waitFor();
        const paused = await hookState(page);
        assert.ok(['pausing', 'paused'].includes(paused.playback), paused.playback);
        assert.equal(paused.engine?.playing, false);
        // The fade (2.5 s) reaches silence. Polled: under load WebKit's audio can run late.
        const fadeStarted = Date.now();
        while ((await outputRms(page)) >= -90) {
          assert.ok(Date.now() - fadeStarted < 8000, 'expected silence after the fade');
          await page.waitForTimeout(100);
        }
        checkNetwork();
        await page.close();
      });

      it('twenty rapid play/pause cycles leave UI and engine agreeing', async () => {
        const page = await harness.browser.newPage();
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(String(error)));
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });
        const checkNetwork = guardNetwork(page, harness.url);
        await page.goto(harness.url);
        // Play appears once a Soundscape is chosen: choose one, then start from paused.
        await tap(harness, page.getByRole('button', { name: 'Coloured noise' }));
        await page.waitForFunction(
          () =>
            (window as { __aura?: { state(): { playback: string } } }).__aura?.state().playback ===
            'playing',
          null,
          { timeout: 15_000 },
        );
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        await page.getByRole('button', { name: 'Play' }).waitFor();
        const button = page
          .locator('button[aria-label="Play"], button[aria-label="Pause"]')
          .first();
        for (let cycle = 0; cycle < 40; cycle++) await tap(harness, button);
        // An even number of taps: back where it started, once everything settles.
        await page.waitForTimeout(1500);
        const label = await button.getAttribute('aria-label');
        const state = await hookState(page);
        const sounding = state.playback === 'playing' || state.playback === 'starting';
        assert.equal(label === 'Pause', sounding, `button says ${label}, engine ${state.playback}`);
        assert.equal(state.engine?.playing ?? false, sounding);
        assert.deepEqual(errors, []);
        checkNetwork();
        await page.close();
      });
    },
  );
}
