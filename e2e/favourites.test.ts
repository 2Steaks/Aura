/**
 * Favourites and persistence across a reload (refinement, handoff 8, ticket 13), in Chromium,
 * Firefox and WebKit against the e2e build: a favourite saved in one tap, the last-used category
 * and the Soundscape chosen there all survive a reload.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import { ENGINES, installed, startHarness, stored, tap, type Harness } from './preview.ts';

interface Hook {
  readonly playback: string;
  readonly engine: { readonly mode: string; readonly macros: Record<string, number> } | null;
}

const hook = (page: Page): Promise<Hook> =>
  page.evaluate(() =>
    JSON.parse(JSON.stringify((window as { __aura?: { state(): unknown } }).__aura?.state())),
  );

async function until(page: Page, done: (state: Hook) => boolean, ms = 10_000) {
  const started = Date.now();
  for (;;) {
    const state = await hook(page);
    if (done(state)) return state;
    if (Date.now() - started > ms) throw new Error(`Timed out at ${JSON.stringify(state)}`);
    await page.waitForTimeout(50);
  }
}

for (const engine of ENGINES) {
  describe(
    `favourites and persistence (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      let page: Page;
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
        page = await harness.browser.newPage();
        await page.goto(harness.url);
        // Ready: a tap before the app has rendered is lost (WebKit especially).
        await page.getByRole('radio', { name: 'Focus', checked: true }).waitFor();
      });
      after(async () => {
        await harness.close();
      });

      it('a one-tap favourite, the category and its chosen Soundscape survive a reload', async () => {
        await tap(harness, page.getByRole('button', { name: 'Coloured noise' }));
        await until(page, (state) => state.playback === 'playing');
        await tap(harness, page.getByRole('button', { name: 'Save as favourite' }));
        // Polled on a timer: the confirmation lasts only a few seconds.
        await page.waitForFunction(
          () => document.body.innerText.includes('Saved to Favourites as “Focus, '),
          undefined,
          { polling: 100 },
        );
        await page.waitForTimeout(300);
        await page.reload();
        await page.getByRole('radio', { name: 'Focus', checked: true }).waitFor();
        assert.equal(
          await page.getByRole('button', { name: 'Coloured noise' }).getAttribute('aria-current'),
          'true',
        );
        await page.getByRole('button', { name: 'Play' }).waitFor();
        const favourites = await stored<{ name?: string; mode: string }>(page, 'favourites');
        assert.equal(favourites.length, 1);
        assert.match(favourites[0]?.name ?? '', /^Focus, /);
        assert.equal(favourites[0]?.mode, 'deep-focus');
      });
    },
  );
}
