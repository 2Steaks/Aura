/**
 * Offline in each engine (QA, handoff 7, ticket 08): after the first visit, with the network
 * off, a reload boots the whole app (fonts included) and it plays, per the snapshot and the
 * output level. Chromium's own run is `offline.test.ts`; this repeats the boot and play in
 * Firefox and WebKit, where Playwright supports service workers, and records any gap.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  installed,
  outputRms,
  startHarness,
  tap,
  type BrowserEngine,
  type Harness,
} from './preview.ts';

for (const engine of ['firefox', 'webkit'] as const satisfies readonly BrowserEngine[]) {
  describe(`offline (${engine})`, { skip: !installed(engine) && `${engine} not installed` }, () => {
    let harness: Harness;
    before(async () => {
      harness = await startHarness(engine, { rebuild: false });
    });
    after(async () => {
      await harness.close();
    });

    it('after the first visit, boots and plays with no network', async () => {
      const context = await harness.browser.newContext();
      const page = await context.newPage();
      await page.goto(harness.url);
      const controlled = await page
        .evaluate(async () => {
          await navigator.serviceWorker.ready;
          return true;
        })
        .catch(() => false);
      assert.ok(controlled, `${engine}: no service worker under Playwright`);
      await page.reload();
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
        timeout: 15_000,
      });
      await context.setOffline(true);
      await page.reload();
      await tap(harness, page.getByRole('button', { name: 'Coloured noise' }));
      await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15_000 });
      await page.waitForTimeout(4000);
      assert.ok((await outputRms(page)) > -60, `${engine}: expected sound offline`);
      // The bundled font loaded from the cache, not a fallback.
      const font = await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.check('16px "Manrope Variable"');
      });
      assert.ok(font, `${engine}: the bundled font is available offline`);
      await context.close();
    });
  });
}
