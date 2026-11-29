/**
 * Persistence and personalisation end to end (QA, handoff 7, ticket 07), in Chromium, Firefox
 * and WebKit against the e2e build, on the browser's real IndexedDB: preferences survive a
 * reload; a session played appears in History; control adjustments are counted in Your sound,
 * and not while learning is off; export → delete everything → import restores the data; and
 * after deleting, nothing personal is left in IndexedDB or localStorage.
 *
 * How feedback moves the generated sound is proven at the engine and personalisation seams
 * (preference.test.ts, personalisation.test.ts): re-application waits a minute by design.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
    () => (window as { __aura?: { state(): { playback: string } } }).__aura?.state().playback,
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

/** One control adjustment: a step up on a slider, left to settle (counted once settled). */
async function adjust(page: Page, name: string) {
  await page.getByRole('slider', { name, exact: true }).focus();
  await page.keyboard.press('PageUp');
  await page.waitForTimeout(1800);
}

for (const engine of ENGINES) {
  describe(
    `persistence (${engine})`,
    { skip: !installed(engine) && `${engine} not installed` },
    () => {
      let harness: Harness;
      let page: Page;
      let checkNetwork: () => void;
      before(async () => {
        harness = await startHarness(engine, { rebuild: engine === 'chromium' });
        const context = await harness.browser.newContext({ acceptDownloads: true });
        page = await context.newPage();
        checkNetwork = guardNetwork(page, harness.url);
        await page.goto(harness.url);
      });
      after(async () => {
        checkNetwork();
        await harness.close();
      });

      it('preferences survive a reload', async () => {
        await tap(harness, page.getByRole('radio', { name: 'Relax' }));
        await tap(harness, page.getByRole('button', { name: 'Sound controls' }));
        await page.getByRole('slider', { name: 'Movement', exact: true }).focus();
        await page.keyboard.press('End');
        await page.waitForTimeout(300);
        await page.reload();
        await page.getByRole('radio', { name: 'Relax', checked: true }).waitFor();
        await tap(harness, page.getByRole('button', { name: 'Sound controls' }));
        assert.equal(
          await page
            .getByRole('slider', { name: 'Movement', exact: true })
            .getAttribute('aria-valuetext'),
          '100%',
        );
      });

      it('a session played appears in History, in its Mode', async () => {
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(async () => (await playback(page)) === 'playing');
        await page.waitForTimeout(2000);
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        // The session ends once the pause outlasts the grace.
        await page.waitForTimeout(E2E_SESSION_GRACE_MS + 500);
        await open(harness, page, /^History/);
        const entry = page.getByRole('dialog').getByRole('listitem').first();
        const text = (await entry.textContent()) ?? '';
        assert.match(text, /Relax/);
        assert.match(text, /under a minute/);
        await close(harness, page);
      });

      it('control adjustments are counted, and not while learning is off', async () => {
        await tap(harness, page.getByRole('button', { name: 'Play' }));
        await until(async () => (await playback(page)) === 'playing');
        await page.getByRole('slider', { name: 'Intensity', exact: true }).waitFor();
        // The session opens a moment after the sound starts; adjustments are learned within it.
        await page.waitForTimeout(1000);
        await adjust(page, 'Intensity');
        await adjust(page, 'Intensity');
        await open(harness, page, /^Your sound/);
        await tap(harness, page.getByRole('tab', { name: 'Relax' }));
        const intensity = page.getByRole('article', { name: 'intensity' });
        await until(async () =>
          /2 control adjustments/.test((await intensity.textContent()) ?? ''),
        ).catch(async (error: unknown) => {
          throw new Error(`${String(error)} Shown: ${await intensity.textContent()}`);
        });
        await tap(harness, page.getByRole('switch', { name: 'Learn from my listening' }));
        await close(harness, page);
        await adjust(page, 'Intensity');
        await open(harness, page, /^Your sound/);
        await tap(harness, page.getByRole('tab', { name: 'Relax' }));
        assert.match((await intensity.textContent()) ?? '', /2 control adjustments/);
        await tap(harness, page.getByRole('switch', { name: 'Learn from my listening' }));
        await close(harness, page);
        await tap(harness, page.getByRole('button', { name: 'Pause' }));
        await page.waitForTimeout(E2E_SESSION_GRACE_MS + 500);
      });

      it('export, delete everything, import: the data comes back; deleted leaves nothing', async () => {
        await open(harness, page, /^Privacy & data/);
        const dialog = page.getByRole('dialog');
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          tap(harness, dialog.getByRole('button', { name: 'Export my data' })),
        ]);
        const path = await download.path();
        const exported = JSON.parse(readFileSync(path, 'utf8')) as { sessions: unknown[] };
        assert.ok(exported.sessions.length >= 1);

        await tap(harness, dialog.getByRole('button', { name: 'Delete all my data' }));
        await tap(harness, dialog.getByRole('button', { name: 'Yes, delete everything' }));
        await dialog.getByText('Everything was deleted.').waitFor();
        // Nothing personal is left: every store in the database is empty, and localStorage holds
        // only interface conveniences.
        const left = await page.evaluate(
          () =>
            new Promise<{ records: number; keys: string[]; stores: string[] }>(
              (resolve, reject) => {
                const request = indexedDB.open('aura-personalisation');
                request.onerror = () => reject(request.error);
                request.onsuccess = () => {
                  const db = request.result;
                  const names = [...db.objectStoreNames].filter((name) => name !== 'meta');
                  const transaction = db.transaction(names, 'readonly');
                  let records = 0;
                  const stores: string[] = [];
                  for (const name of names) {
                    const count = transaction.objectStore(name).count();
                    count.onsuccess = () => {
                      records += count.result;
                      if (count.result > 0) stores.push(name);
                    };
                  }
                  transaction.oncomplete = () => {
                    db.close();
                    resolve({ records, keys: Object.keys(localStorage), stores });
                  };
                };
              },
            ),
        );
        assert.equal(left.records, 0, `left in ${left.stores.join(', ')}`);
        assert.ok(
          left.keys.every((key) => key.startsWith('aura.convenience.')),
          left.keys.join(),
        );

        await page.getByLabel('Import from a file').setInputFiles(path);
        await tap(harness, dialog.getByRole('button', { name: 'Replace my data' }));
        await dialog.getByText(/was imported/).waitFor();
        await close(harness, page);
        await open(harness, page, /^History/);
        // The list loads a moment after the screen opens.
        await page.getByRole('dialog').getByRole('listitem').first().waitFor();
        assert.match((await page.getByRole('dialog').textContent()) ?? '', /Relax/);
        await close(harness, page);
      });
    },
  );
}
