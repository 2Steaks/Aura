/**
 * Core features end to end (QA, handoff 7, ticket 06), in Chromium, Firefox and WebKit against
 * the e2e build: every Mode can be chosen and the engine plays it; every sound control moves its
 * macro in the direction it says; volume lowers the actual output; the session timer keeps real
 * time over a short stretch. Long timings (a two-hour session, a sleep timer's whole fade) are
 * proven with a controlled clock in the component and engine suites, recorded in the matrix.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import {
  E2E_SESSION_GRACE_MS,
  ENGINES,
  guardNetwork,
  installed,
  outputRms,
  startHarness,
  tap,
  type Harness,
} from './preview.ts';

interface Snapshot {
  readonly playback: string;
  readonly engine: {
    readonly mode: string;
    readonly playing: boolean;
    readonly macros: Record<string, number>;
    readonly volume: number;
  } | null;
}

const snapshot = (page: Page): Promise<Snapshot> =>
  page.evaluate(() =>
    JSON.parse(JSON.stringify((window as { __aura?: { state(): unknown } }).__aura?.state())),
  );

async function until(page: Page, done: (state: Snapshot) => boolean, ms = 10_000) {
  const started = Date.now();
  for (;;) {
    const state = await snapshot(page);
    if (done(state)) return state;
    if (Date.now() - started > ms) throw new Error(`Timed out: ${JSON.stringify(state.playback)}`);
    await page.waitForTimeout(100);
  }
}

for (const engine of ENGINES) {
  describe(
    `core features (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      let page: Page;
      let checkNetwork: () => void;
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
        page = await harness.browser.newPage();
        checkNetwork = guardNetwork(page, harness.url);
        await page.goto(harness.url);
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(page, (state) => state.playback === 'playing');
      });
      after(async () => {
        checkNetwork();
        await harness.close();
      });

      it('every Mode can be chosen, and the engine plays it', async () => {
        for (const [name, id] of [
          ['Creative', 'creative'],
          ['Relax', 'relax'],
          ['Sleep', 'sleep'],
          ['Deep Focus', 'deep-focus'],
        ] as const) {
          await tap(harness, page.getByRole('radio', { name }));
          const state = await until(page, (each) => each.engine?.mode === id);
          assert.equal(state.engine?.playing, true, `${name} playing`);
        }
      });

      it('every sound control moves its macro the way it says', async () => {
        await tap(harness, page.getByRole('button', { name: 'Sound controls' }));
        for (const [label, macro] of [
          ['Intensity', 'intensity'],
          ['Texture', 'texture'],
          ['Movement', 'movement'],
        ] as const) {
          const slider = page.getByRole('slider', { name: label, exact: true });
          await slider.focus();
          await page.keyboard.press('End');
          await until(page, (state) => state.engine?.macros[macro] === 1);
          await page.keyboard.press('Home');
          await until(page, (state) => state.engine?.macros[macro] === 0);
          await page.keyboard.press('PageUp');
          await until(page, (state) => Math.abs((state.engine?.macros[macro] ?? 0) - 0.2) < 1e-9);
        }
      });

      it('volume lowers the actual output', async () => {
        const volume = page.getByRole('slider', { name: 'Volume', exact: true });
        await volume.focus();
        await page.keyboard.press('End');
        await page.waitForTimeout(1500);
        const loud = await outputRms(page);
        await page.keyboard.press('Home');
        await until(page, (state) => state.engine?.volume === 0);
        await page.waitForTimeout(1000);
        const quiet = await outputRms(page);
        assert.ok(loud > -60, `sounding at full volume (${loud} dBFS)`);
        assert.ok(quiet < loud - 40, `volume 0 is far quieter (${loud} → ${quiet} dBFS)`);
        await page.keyboard.press('End');
      });

      it('the session timer keeps real time', async () => {
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        await until(page, (state) => state.engine?.playing === false);
        // Past the pause grace, so the next play starts a new session from 0:00.
        await page.waitForTimeout(E2E_SESSION_GRACE_MS + 500);
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(page, (state) => state.playback === 'playing');
        const started = Date.now();
        await page.waitForTimeout(5200);
        const shown = (await page.getByLabel(/^Listening for/).textContent()) ?? '';
        const [minutes, seconds] = shown.split(':').map(Number);
        const elapsed = (minutes ?? 0) * 60 + (seconds ?? 0);
        const real = (Date.now() - started) / 1000;
        assert.ok(Math.abs(elapsed - real) <= 1.5, `timer ${shown} against ${real.toFixed(1)} s`);
      });
    },
  );
}
