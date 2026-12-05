/**
 * The end-to-end harness (handoffs 6–7, seam B): the production build plus a read-only test
 * hook (`dist-e2e`), served by Vite's preview server with its service worker, driven by
 * Playwright in Chromium, Firefox or WebKit. Each suite starts its own server on a free port.
 */
import assert from 'node:assert/strict';
import { chromium, firefox, webkit, type Browser, type Locator, type Page } from 'playwright';
import { build, preview, type PreviewServer } from 'vite';

/** The e2e build: the production build plus the read-only test hook (src/app/test-hook.ts). */
export const E2E_OUT_DIR = 'dist-e2e';
/** The e2e build's pause grace, ms: after this, a paused session has ended. */
export const E2E_SESSION_GRACE_MS = 1000;

export type BrowserEngine = 'chromium' | 'firefox' | 'webkit';
export const ENGINES: readonly BrowserEngine[] = ['chromium', 'firefox', 'webkit'];

/** Build the app for the e2e suites, optionally stamped (two builds that differ). */
export async function buildForTests(stamp = ''): Promise<void> {
  process.env.VITE_AURA_TEST_HOOK = '1';
  // A one-second pause grace instead of a minute (src/listening/session.ts), so suites don't
  // wait for a paused session to end.
  process.env.VITE_AURA_SESSION_GRACE_MS = String(E2E_SESSION_GRACE_MS);
  process.env.AURA_BUILD = stamp;
  // A clone may lack the pieces' audio (never in git): precache only what is on disk.
  process.env.AURA_PIECES_ON_DISK = '1';
  // ... and from the preview server, never R2: the suites allow no external requests.
  const piecesBase = process.env.VITE_PIECES_BASE_URL;
  process.env.VITE_PIECES_BASE_URL = '';
  process.env.AURA_OUT_DIR = E2E_OUT_DIR;
  try {
    await build({ logLevel: 'silent', build: { outDir: E2E_OUT_DIR, emptyOutDir: true } });
  } finally {
    delete process.env.VITE_AURA_TEST_HOOK;
    delete process.env.VITE_AURA_SESSION_GRACE_MS;
    delete process.env.AURA_BUILD;
    delete process.env.AURA_PIECES_ON_DISK;
    if (piecesBase === undefined) delete process.env.VITE_PIECES_BASE_URL;
    else process.env.VITE_PIECES_BASE_URL = piecesBase;
    delete process.env.AURA_OUT_DIR;
  }
}

export interface Harness {
  readonly url: string;
  readonly engine: BrowserEngine;
  readonly browser: Browser;
  close(): Promise<void>;
}

const LAUNCHERS = { chromium, firefox, webkit };

export async function startHarness(
  engine: BrowserEngine = 'chromium',
  { rebuild = true } = {},
): Promise<Harness> {
  if (rebuild) await buildForTests();
  const server: PreviewServer = await preview({
    preview: { port: 0, strictPort: false, host: '127.0.0.1' },
    build: { outDir: E2E_OUT_DIR },
    logLevel: 'silent',
  });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview address.');
  const browser = await LAUNCHERS[engine].launch(
    engine === 'chromium' ? { args: ['--autoplay-policy=no-user-gesture-required'] } : {},
  );
  return {
    url: `http://127.0.0.1:${address.port}`,
    engine,
    browser,
    async close() {
      await browser.close();
      await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
    },
  };
}

/** Whether Playwright has this browser installed here (suites skip the ones it hasn't). */
export function installed(engine: BrowserEngine): boolean {
  try {
    return LAUNCHERS[engine].executablePath().length > 0 && Boolean(LAUNCHERS[engine]);
  } catch {
    return false;
  }
}

/**
 * A tap. Real mouse input everywhere but WebKit, where Playwright 27.2's mouse doesn't reach
 * any page in this environment (a plain test page included), so the click is dispatched.
 */
export async function tap(harness: Harness, target: Locator): Promise<void> {
  if (harness.engine === 'webkit') await target.dispatchEvent('click');
  else await target.click();
}

/**
 * Fails the test on any request leaving the app's origin. Returns a check to call at the end.
 */
export function guardNetwork(page: Page, origin: string): () => void {
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== origin) {
      foreign.push(request.url());
    }
  });
  return () => assert.deepEqual(foreign, [], `requests to other origins: ${foreign.join(', ')}`);
}

/** The engine's snapshot through the test hook. */
export interface HookState {
  readonly playback: string;
  readonly engine: { readonly playing: boolean; readonly mode: string } | null;
}

export function hookState(page: Page): Promise<HookState> {
  return page.evaluate(() => {
    const hook = (window as { __aura?: { state(): unknown } }).__aura;
    if (!hook) throw new Error('No test hook: is this the e2e build?');
    return JSON.parse(JSON.stringify(hook.state())) as HookState;
  });
}

/** The output's RMS level now, dBFS (−Infinity when silent), through the test hook. */
export function outputRms(page: Page): Promise<number> {
  return page.evaluate(() => {
    const hook = (window as { __aura?: { outputLevel(): { rmsDbfs: number } | null } }).__aura;
    return hook?.outputLevel()?.rmsDbfs ?? -Infinity;
  });
}

/**
 * Every record in one of the personalisation database's stores (`sessions`, `favourites`):
 * what AURA keeps, read straight from IndexedDB now that no screen lists it.
 */
export function stored<T = Record<string, unknown>>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(
    (name) =>
      new Promise<T[]>((resolve, reject) => {
        const request = indexedDB.open('aura-personalisation');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const all = db.transaction(name, 'readonly').objectStore(name).getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => {
            db.close();
            resolve(all.result as T[]);
          };
        };
      }),
    store,
  );
}
