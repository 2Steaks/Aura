/**
 * Favourites and persistence across a reload (refinement, handoff 8, ticket 13), in Chromium,
 * Firefox and WebKit against the e2e build: a control setting, a favourite saved in one tap and
 * the last-used Mode all survive a reload; and the favourite, reopened, plays with sound.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import { ENGINES, installed, outputRms, startHarness, tap, type Harness } from './preview.ts';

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
        await page.getByRole('radio', { name: 'Deep Focus', checked: true }).waitFor();
      });
      after(async () => {
        await harness.close();
      });

      it('a control, a one-tap favourite and the last Mode survive a reload', async () => {
        await tap(harness, page.getByRole('radio', { name: 'Creative' }));
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(page, (state) => state.playback === 'playing');
        await tap(harness, page.getByRole('button', { name: 'Sound controls' }));
        await page.getByRole('slider', { name: 'Movement', exact: true }).focus();
        await page.keyboard.press('Home');
        await until(page, (state) => state.engine?.macros.movement === 0);
        await tap(harness, page.getByRole('button', { name: 'Save as favourite' }));
        // Polled on a timer: the confirmation lasts only a few seconds.
        await page.waitForFunction(
          () => document.body.innerText.includes('Saved to Favourites as “Creative, '),
          undefined,
          { polling: 100 },
        );
        await page.waitForTimeout(300);
        await page.reload();
        await page.getByRole('radio', { name: 'Creative', checked: true }).waitFor();
        await tap(harness, page.getByRole('button', { name: 'Sound controls' }));
        assert.equal(
          await page
            .getByRole('slider', { name: 'Movement', exact: true })
            .getAttribute('aria-valuenow'),
          '0',
        );
        await tap(harness, page.getByRole('button', { name: 'Menu' }));
        await tap(harness, page.getByRole('button', { name: /^Favourites/ }));
        await page
          .getByRole('dialog')
          .getByRole('listitem', { name: /^Creative, / })
          .waitFor();
      });

      it('the favourite, reopened, plays with sound', async () => {
        // Somewhere else first.
        await tap(harness, page.getByRole('button', { name: 'Close' }));
        await tap(harness, page.getByRole('radio', { name: 'Relax' }));
        await tap(harness, page.getByRole('button', { name: 'Menu' }));
        await tap(harness, page.getByRole('button', { name: /^Favourites/ }));
        // The favourite's own Play (the sheet also has the small playback button).
        await tap(
          harness,
          page.getByRole('dialog').getByRole('listitem').getByRole('button', { name: 'Play' }),
        );
        const state = await until(
          page,
          (each) => each.playback === 'playing' && each.engine?.mode === 'creative',
        );
        assert.equal(state.engine?.macros.movement, 0);
        await page.waitForTimeout(4000);
        assert.ok((await outputRms(page)) > -60, 'sounding');
      });
    },
  );
}
