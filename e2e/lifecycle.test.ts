/**
 * The audio lifecycle in real browsers (QA, handoff 7, ticket 10), Chromium, Firefox and WebKit
 * against the e2e build: a forced suspension of the live context (what the system does on a
 * call) shows as "tap to carry on" within a second; a tap resumes it with sound; hiding and
 * showing the page leaves the button and the engine agreeing. The audible side of resuming
 * (silence, then a fade-in) is Seam A: src/engine/interrupt.test.ts.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import { ENGINES, installed, outputRms, startHarness, tap, type Harness } from './preview.ts';

/** Within this long the interface must say the sound was stopped (polling is 250 ms). */
const REPORT_WITHIN_MS = 1000;

const playback = (page: Page) =>
  page.evaluate(
    () => (window as { __aura?: { state(): { playback: string } } }).__aura?.state().playback ?? '',
  );

async function until(check: () => Promise<boolean>, ms = 10_000) {
  const started = Date.now();
  while (!(await check())) {
    if (Date.now() - started > ms) throw new Error('Timed out.');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return Date.now() - started;
}

for (const engine of ENGINES) {
  describe(
    `lifecycle (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      let page: Page;
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
        page = await harness.browser.newPage();
        // Keep a handle on every audio context the page makes, to suspend it as the system would.
        await page.addInitScript(() => {
          const Original = window.AudioContext;
          const made: AudioContext[] = [];
          (window as { __contexts?: AudioContext[] }).__contexts = made;
          window.AudioContext = class extends Original {
            constructor(options?: AudioContextOptions) {
              super(options);
              made.push(this);
            }
          };
        });
        await page.goto(harness.url);
        // Nothing plays until a Soundscape is chosen: Focus opens first, on Coloured noise.
        await tap(harness, page.getByRole('button', { name: 'Coloured noise' }));
        await until(async () => (await playback(page)) === 'playing');
      });
      after(async () => {
        await harness.close();
      });

      it('a suspension by the system shows within a second, and a tap resumes with sound', async () => {
        await page.waitForTimeout(3000);
        await page.evaluate(() =>
          (window as { __contexts?: AudioContext[] }).__contexts?.at(-1)?.suspend(),
        );
        const took = await until(async () => (await playback(page)) === 'interrupted');
        assert.ok(took <= REPORT_WITHIN_MS, `reported after ${took} ms`);
        await page.getByText('Tap play to carry on.').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Play' }).count(), 1);
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(async () => (await playback(page)) === 'playing');
        await page.waitForTimeout(4000);
        assert.ok((await outputRms(page)) > -60, 'sounding again after the resume');
      });

      it('hiding and showing the page leaves button and engine agreeing', async () => {
        for (const state of ['hidden', 'visible'] as const) {
          await page.evaluate((visibility) => {
            Object.defineProperty(document, 'visibilityState', {
              configurable: true,
              get: () => visibility,
            });
            document.dispatchEvent(new Event('visibilitychange'));
          }, state);
          await page.waitForTimeout(400);
          const heard = await playback(page);
          const label = await page
            .locator('button[aria-label="Play"], button[aria-label="Pause"]')
            .first()
            .getAttribute('aria-label');
          assert.equal(
            label === 'Pause',
            heard === 'playing' || heard === 'starting',
            `${state}: ${label} / ${heard}`,
          );
        }
        // Desktop: hiding changes nothing.
        assert.equal(await playback(page), 'playing');
      });
    },
  );
}
