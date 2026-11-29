/**
 * A WebKit smoke run (local-first ticket 12), opt-in: `npm run e2e:webkit` after
 * `npx playwright install webkit`. Playwright's WebKit on macOS is not iOS Safari (no silent
 * switch, no interruptions, no Home Screen, different audio routing), so this is a smoke test
 * of the build in WebKit's engine, never counted as iOS verification.
 *
 * Clicks are dispatched to the elements rather than made with the mouse: in this environment
 * (Playwright WebKit 27.2 on macOS 26) mouse clicks don't reach any page, a plain test page
 * included, so they say nothing about AURA. A dispatched click still runs the same handlers.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { webkit, type Browser, type Locator } from 'playwright';
import { preview, type PreviewServer } from 'vite';

let server: PreviewServer;
let browser: Browser;
let url: string;

const tap = (target: Locator) => target.dispatchEvent('click');

before(async () => {
  server = await preview({ preview: { port: 0, host: '127.0.0.1' }, logLevel: 'silent' });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview address.');
  url = `http://127.0.0.1:${address.port}`;
  browser = await webkit.launch();
});

after(async () => {
  await browser.close();
  await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
});

describe('WebKit smoke', () => {
  it('opens, plays, pauses and opens every screen without a page error', async () => {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto(url);
    await tap(page.getByRole('button', { name: 'Play' }));
    await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15_000 });
    for (const screen of [/^Soundscapes/, /^Sound design/, /^Settings/, /^Privacy & data/]) {
      await tap(page.getByRole('button', { name: 'Menu' }));
      await tap(page.getByRole('button', { name: screen }));
      await page.getByRole('dialog').waitFor();
      await tap(page.getByRole('button', { name: 'Close' }));
      await page.getByRole('dialog').waitFor({ state: 'detached' });
    }
    await tap(page.getByRole('button', { name: 'Pause' }).first());
    await page.getByRole('button', { name: 'Play' }).first().waitFor();
    assert.deepEqual(errors, []);
  });

  it('makes sound in WebKit (the developer view’s output readout)', async () => {
    const page = await browser.newPage();
    await page.goto(`${url}/?dev`);
    await tap(page.getByRole('button', { name: 'Start' }));
    await page.waitForTimeout(5000);
    const text = (await page.locator('main').textContent()) ?? '';
    const match = /(-?\d+(?:\.\d+)?) dBFS/.exec(text);
    const level = match ? Number(match[1]) : -Infinity;
    assert.ok(level > -60, `expected sound in WebKit, measured ${level} dBFS`);
  });
});
