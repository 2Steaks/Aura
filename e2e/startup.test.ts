/**
 * Startup, play and pause, and Mode switching (refinement, handoff 8, tickets 09 and 14), in
 * Chromium, Firefox and WebKit against the e2e build: the app is ready with the last-used Mode
 * chosen; the first tap leaves a running context and a playing engine; switching while playing
 * plays the new Mode, switching while paused just chooses it; all of it by keyboard alone too;
 * reduced motion is honoured; and nothing logs an error.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import { ENGINES, installed, startHarness, tap, type Harness } from './preview.ts';

interface Hook {
  readonly playback: string;
  readonly contextState: string | null;
  readonly engine: { readonly mode: string; readonly playing: boolean } | null;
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
    `startup and switching (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      let page: Page;
      const errors: string[] = [];
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
        page = await harness.browser.newPage();
        page.on('pageerror', (error) => errors.push(String(error)));
        page.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });
        await page.goto(harness.url);
      });
      after(async () => {
        assert.deepEqual(errors, []);
        await harness.close();
      });

      it('opens ready with the last-used Mode chosen, before any tap', async () => {
        await tap(harness, page.getByRole('radio', { name: 'Relax' }));
        await page.waitForTimeout(300);
        await page.reload();
        await page.getByRole('radio', { name: 'Relax', checked: true }).waitFor();
        const state = await hook(page);
        assert.equal(state.playback, 'idle');
        assert.equal(state.contextState, null);
      });

      it('the first tap leaves a running context and a playing engine', async () => {
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        const state = await until(page, (each) => each.playback === 'playing');
        assert.equal(state.contextState, 'running');
        assert.equal(state.engine?.mode, 'relax');
      });

      it('switching while playing plays the new Mode; while paused, just chooses it', async () => {
        await tap(harness, page.getByRole('radio', { name: 'Focus' }));
        const playing = await until(page, (each) => each.engine?.mode === 'deep-focus');
        assert.equal(playing.playback, 'playing');
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        await until(page, (each) => each.engine?.playing === false);
        await tap(harness, page.getByRole('radio', { name: 'Sleep' }));
        const paused = await until(page, (each) => each.engine?.mode === 'sleep');
        assert.equal(paused.engine?.playing, false);
        assert.ok(['paused', 'pausing'].includes(paused.playback), paused.playback);
      });

      it('by keyboard alone: space plays and pauses, the number keys choose Modes', async () => {
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.keyboard.press('Space');
        await until(page, (each) => each.playback === 'playing');
        // The keys follow the categories as shown: 1 ADHD, 2 Sleep, 3 Focus, 4 Relax.
        await page.keyboard.press('4');
        await until(page, (each) => each.engine?.mode === 'relax' && each.playback === 'playing');
        await page.keyboard.press('Space');
        await until(page, (each) => each.engine?.playing === false);
        await page.keyboard.press('3');
        const state = await until(page, (each) => each.engine?.mode === 'deep-focus');
        assert.equal(state.engine?.playing, false);
      });

      it('honours reduced motion', async () => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForFunction(
          () =>
            document.querySelector<HTMLElement>('[data-testid="visualisation"]')?.dataset
              .reducedMotion === 'true',
        );
        await page.emulateMedia({ reducedMotion: 'no-preference' });
      });
    },
  );
}
