/**
 * The installed, offline app (local-first ticket 06), against the production build:
 * - after the first visit, offline reload boots the app and it plays (a non-silent output);
 * - no request ever leaves the app's own origin, loading or playing;
 * - every built file is in the service worker's precache, but Nature's recordings, which are
 *   cached the first time they play and then play offline (ADR 0029);
 * - the manifest is valid and Chromium finds the app installable.
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { Page } from 'playwright';
import { E2E_OUT_DIR, startHarness, type Harness } from './preview.ts';

let harness: Harness;

before(async () => {
  harness = await startHarness();
});

after(async () => {
  await harness.close();
});

/** Load the app and wait until its service worker controls the page. */
async function controlled(page: Page, url: string): Promise<void> {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
}

/** The developer view's readout of the actual output level, in dBFS (−Infinity when silent). */
async function outputLevel(page: Page): Promise<number> {
  const text = (await page.locator('main').textContent()) ?? '';
  const match = /(-?\d+(?:\.\d+)?) dBFS/.exec(text);
  return match ? Number(match[1]) : -Infinity;
}

describe('offline app shell', () => {
  it('after the first visit, boots and plays with no network', async () => {
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    await controlled(page, `${harness.url}/?dev`);
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('button', { name: 'Start' }).click();
    await page.waitForFunction(
      () => /-?\d+(\.\d+)? dBFS/.test(document.body.textContent ?? ''),
      null,
      {
        timeout: 15_000,
      },
    );
    // Past the fade-in: clearly sounding.
    await page.waitForTimeout(4000);
    const level = await outputLevel(page);
    assert.ok(level > -60, `expected sound offline, measured ${level} dBFS`);
    // And the Listening view itself boots offline.
    await page.goto(harness.url);
    await page.getByRole('button', { name: 'Coloured noise' }).waitFor();
    await context.close();
  });

  it('never requests anything from another origin, loading or playing', async () => {
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    const foreign: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (!['http:', 'https:'].includes(url.protocol)) return;
      if (url.origin !== harness.url) foreign.push(request.url());
    });
    await page.goto(harness.url);
    await page.getByRole('button', { name: 'Coloured noise' }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('button', { name: /^Settings/ }).click();
    await page.waitForTimeout(500);
    assert.deepEqual(foreign, []);
    await context.close();
  });

  it('precaches every built file', () => {
    const dist = join(import.meta.dirname, '..', E2E_OUT_DIR);
    const worker = readFileSync(join(dist, 'sw.js'), 'utf8');
    const files = (function walk(dir: string): string[] {
      return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
      );
    })(dist)
      .map((file) => relative(dist, file))
      // The worker itself and its runtime aren't precached by it.
      .filter((file) => file !== 'sw.js' && !/^workbox-.*\.js$/.test(file));
    // Nature's recordings (ADR 0029) and the rendered noise beds (ADR 0031) are cached as
    // they first play, never precached.
    const runtime = files.filter(
      (file) => file.startsWith('pieces/nature-') || file.startsWith('beds/'),
    );
    const missing = files
      .filter((file) => !runtime.includes(file))
      .filter((file) => !worker.includes(`"${file}"`));
    assert.deepEqual(missing, [], `not precached: ${missing.join(', ')}`);
    const precachedRuntime = runtime.filter((file) => worker.includes(`"${file}"`));
    assert.deepEqual(
      precachedRuntime,
      [],
      `runtime assets precached: ${precachedRuntime.join(', ')}`,
    );
    assert.ok(worker.includes('aura-nature-recordings'), 'nature recordings cached at runtime');
    assert.ok(worker.includes('aura-noise-beds'), 'noise beds cached at runtime');
    assert.ok(
      files.some((file) => /noise-processor-.*\.js$/.test(file)),
      'worklet module built',
    );
    assert.ok(
      files.some((file) => /nature-processor-.*\.js$/.test(file)),
      'nature worklet module built',
    );
    assert.ok(
      files.some((file) => file.endsWith('.woff2')),
      'font built',
    );
  });

  it('ships a designed piece’s chunks in dist and precaches them', () => {
    const root = join(import.meta.dirname, '..');
    const recipe = JSON.parse(
      readFileSync(join(root, 'soundscapes', 'warm-chords-birdsong', 'recipe.json'), 'utf8'),
    ) as { piece?: { id?: string } };
    const id = recipe.piece?.id;
    if (!id) throw new Error('Warm Chords and Birdsong lost its piece');
    const files = JSON.parse(
      readFileSync(join(root, 'src/engine/manifest/pieces', id, 'files.json'), 'utf8'),
    ) as { files: { url: string }[] };
    const dist = join(root, E2E_OUT_DIR);
    const present = files.files
      .map((file) => file.url)
      .filter((url) => existsSync(join(root, 'public', url)));
    if (present.length === 0) return; // a clone without the piece audio
    const worker = readFileSync(join(dist, 'sw.js'), 'utf8');
    for (const url of present.slice(0, 3)) {
      assert.ok(existsSync(join(dist, url)), `${url} in dist`);
      assert.ok(worker.includes(`"${url}"`), `${url} precached`);
    }
  });

  it('caches a Nature recording the first time it plays, then serves it offline', async () => {
    const dist = join(import.meta.dirname, '..', E2E_OUT_DIR);
    const files = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '..', 'src/engine/manifest/pieces/nature-rain/files.json'),
        'utf8',
      ),
    ) as { files: { url: string }[] };
    const chunk = files.files
      .map((file) => file.url)
      .find((url) => {
        try {
          readFileSync(join(dist, url));
          return true;
        } catch {
          return false;
        }
      });
    if (!chunk) return; // a clone without the recordings: nothing to cache
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    await controlled(page, harness.url);
    const fetchStatus = (url: string) =>
      page.evaluate(async (u) => (await fetch(`/${u}`)).status, url);
    assert.equal(await fetchStatus(chunk), 200, 'online');
    await context.setOffline(true);
    assert.equal(await fetchStatus(chunk), 200, 'offline, from the cache');
    const cached = await page.evaluate(async () => {
      const cache = await caches.open('aura-nature-recordings');
      return (await cache.keys()).length;
    });
    assert.ok(cached >= 1, 'in the nature recordings cache');
    await context.close();
  });

  it('the production build has no test hook; the e2e build has it', async () => {
    const assets = join(import.meta.dirname, '..', 'dist', 'assets');
    const production = readdirSync(assets)
      .filter((file) => file.endsWith('.js'))
      .map((file) => readFileSync(join(assets, file), 'utf8'))
      .join('');
    assert.ok(!production.includes('__aura'), 'test hook in the production bundle');
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    await page.goto(harness.url);
    await page.waitForFunction(() => (window as { __aura?: unknown }).__aura !== undefined);
    await context.close();
  });

  it('has a valid manifest, and Chromium finds the app installable', async () => {
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    await controlled(page, harness.url);
    const manifest = (await (
      await page.request.get(`${harness.url}/manifest.webmanifest`)
    ).json()) as {
      name: string;
      display: string;
      theme_color: string;
      background_color: string;
      start_url: string;
      icons: { src: string; sizes: string; purpose?: string }[];
    };
    assert.equal(manifest.name, 'AURA');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#060914');
    assert.equal(manifest.background_color, '#060914');
    assert.ok(
      manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable'),
    );
    for (const icon of manifest.icons) {
      const response = await page.request.get(`${harness.url}/${icon.src}`);
      assert.equal(response.status(), 200, icon.src);
    }
    const session = await context.newCDPSession(page);
    const { installabilityErrors } = (await session.send('Page.getInstallabilityErrors')) as {
      installabilityErrors: { errorId: string }[];
    };
    assert.deepEqual(installabilityErrors, []);
    await context.close();
  });
  it('caches a rendered bed the first time it appears, then serves it offline', async () => {
    const dist = join(import.meta.dirname, '..', E2E_OUT_DIR);
    const files = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '..', 'src/engine/beds/deep-focus.soft-noise/files.json'),
        'utf8',
      ),
    ) as { files: { url: string }[] };
    const chunk = files.files
      .map((file) => file.url)
      .find((url) => {
        try {
          readFileSync(join(dist, url));
          return true;
        } catch {
          return false;
        }
      });
    if (!chunk) return; // a clone without the bed audio: nothing to cache
    const context = await harness.browser.newContext();
    const page = await context.newPage();
    await controlled(page, harness.url);
    const fetchStatus = (url: string) =>
      page.evaluate(async (u) => (await fetch(`/${u}`)).status, url);
    assert.equal(await fetchStatus(chunk), 200, 'online');
    await context.setOffline(true);
    assert.equal(await fetchStatus(chunk), 200, 'offline, from the cache');
    const cached = await page.evaluate(async () => {
      const cache = await caches.open('aura-noise-beds');
      return (await cache.keys()).length;
    });
    assert.ok(cached >= 1, 'in the noise beds cache');
    await context.close();
  });
});
