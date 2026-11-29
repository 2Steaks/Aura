/**
 * Data stays local (refinement, handoff 8, ticket 12), in Chromium, Firefox and WebKit against
 * the e2e build: a full scripted session (every Mode, the controls, a favourite, a rating,
 * an export) never requests anything from another origin; and the exported file, imported in a
 * fresh browser profile, brings back the preferences, the favourite and the history.
 * Reset clearing everything is `persistence.test.ts`.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import {
  E2E_SESSION_GRACE_MS,
  ENGINES,
  guardNetwork,
  installed,
  startHarness,
  tap,
  type Harness,
} from './preview.ts';

const playback = (page: Page) =>
  page.evaluate(
    () => (window as { __aura?: { state(): { playback: string } } }).__aura?.state().playback ?? '',
  );

async function until(check: () => Promise<boolean>, ms = 10_000) {
  const started = Date.now();
  while (!(await check())) {
    if (Date.now() - started > ms) throw new Error('Timed out.');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

async function open(harness: Harness, page: Page, screen: RegExp) {
  await tap(harness, page.getByRole('button', { name: 'Menu' }));
  await tap(harness, page.getByRole('button', { name: screen }));
  await page.getByRole('dialog').waitFor();
}

async function close(harness: Harness, page: Page) {
  await tap(harness, page.getByRole('button', { name: 'Close' }));
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}

for (const engine of ENGINES) {
  describe(
    `data stays local (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      let exported = '';
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
      });
      after(async () => {
        await harness.close();
      });

      it('a full session never reaches another origin, and exports its data', async () => {
        const context = await harness.browser.newContext({ acceptDownloads: true });
        const page = await context.newPage();
        const checkNetwork = guardNetwork(page, harness.url);
        await page.goto(harness.url);
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(async () => (await playback(page)) === 'playing');
        for (const name of ['Creative', 'Sleep', 'Deep Focus', 'Relax']) {
          await tap(harness, page.getByRole('radio', { name }));
          await page.waitForTimeout(200);
        }
        await tap(harness, page.getByRole('button', { name: 'Sound controls' }));
        await page.getByRole('slider', { name: 'Movement', exact: true }).focus();
        await page.keyboard.press('Home');
        // A favourite in one tap, then named in the list.
        await tap(harness, page.getByRole('button', { name: 'Save as favourite' }));
        await page.getByText(/^Saved to Favourites as/).waitFor();
        await open(harness, page, /^Favourites/);
        await tap(harness, page.getByRole('dialog').getByRole('button', { name: 'Rename' }));
        await page.getByRole('dialog').getByLabel('New name').fill('Quiet desk');
        await tap(harness, page.getByRole('dialog').getByRole('button', { name: 'Save name' }));
        await page.getByRole('dialog').getByRole('listitem', { name: 'Quiet desk' }).waitFor();
        await close(harness, page);
        // A session ended, then rated in History.
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        await page.waitForTimeout(E2E_SESSION_GRACE_MS + 500);
        await open(harness, page, /^History/);
        await page.getByRole('dialog').getByRole('listitem').first().waitFor();
        await tap(harness, page.getByRole('dialog').getByRole('button', { name: 'Liked' }).first());
        await close(harness, page);
        // Export.
        await open(harness, page, /^Privacy & data/);
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          tap(harness, page.getByRole('dialog').getByRole('button', { name: 'Export my data' })),
        ]);
        const path = await download.path();
        const { readFileSync } = await import('node:fs');
        exported = readFileSync(path, 'utf8');
        checkNetwork();
        await context.close();
        const file = JSON.parse(exported) as {
          favourites: { name?: string }[];
          sessions: unknown[];
          interfaceSettings: { mode: string };
        };
        assert.equal(file.favourites[0]?.name, 'Quiet desk');
        assert.ok(file.sessions.length >= 1);
        assert.equal(file.interfaceSettings.mode, 'relax');
      });

      it('imported in a fresh profile, it brings everything back', async () => {
        const context = await harness.browser.newContext();
        const page = await context.newPage();
        const checkNetwork = guardNetwork(page, harness.url);
        await page.goto(harness.url);
        await page.getByRole('radio', { name: 'Deep Focus', checked: true }).waitFor();
        await open(harness, page, /^Privacy & data/);
        await page.getByLabel('Import from a file').setInputFiles({
          name: 'aura.json',
          mimeType: 'application/json',
          buffer: Buffer.from(exported),
        });
        await tap(
          harness,
          page.getByRole('dialog').getByRole('button', { name: 'Replace my data' }),
        );
        await page
          .getByRole('dialog')
          .getByText(/was imported/)
          .waitFor();
        await close(harness, page);
        // Preferences: the Mode and the control.
        await page.getByRole('radio', { name: 'Relax', checked: true }).waitFor();
        // The favourite and the history.
        await open(harness, page, /^Favourites/);
        await page.getByRole('dialog').getByRole('listitem', { name: 'Quiet desk' }).waitFor();
        await close(harness, page);
        await open(harness, page, /^History/);
        await page.getByRole('dialog').getByRole('listitem').first().waitFor();
        assert.equal(
          await page
            .getByRole('dialog')
            .getByRole('button', { name: 'Liked' })
            .first()
            .getAttribute('aria-pressed'),
          'true',
        );
        checkNetwork();
        await context.close();
      });
    },
  );
}
