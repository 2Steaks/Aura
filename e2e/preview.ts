/**
 * The end-to-end harness (handoff 6, seam 3): the production build served by Vite's preview
 * server, driven by Playwright's Chromium. Each suite starts its own server on a free port.
 */
import { chromium, type Browser } from 'playwright';
import { build, preview, type PreviewServer } from 'vite';

/** The e2e build: the production build plus the read-only test hook (src/app/test-hook.ts). */
export const E2E_OUT_DIR = 'dist-e2e';

/** Build the app for the e2e suites, optionally stamped (two builds that differ). */
export async function buildForTests(stamp = ''): Promise<void> {
  process.env.VITE_AURA_TEST_HOOK = '1';
  process.env.AURA_BUILD = stamp;
  try {
    await build({ logLevel: 'silent', build: { outDir: E2E_OUT_DIR, emptyOutDir: true } });
  } finally {
    delete process.env.VITE_AURA_TEST_HOOK;
    delete process.env.AURA_BUILD;
  }
}

export interface Harness {
  readonly url: string;
  readonly browser: Browser;
  close(): Promise<void>;
}

export async function startHarness(): Promise<Harness> {
  await buildForTests();
  const server: PreviewServer = await preview({
    preview: { port: 0, strictPort: false, host: '127.0.0.1' },
    build: { outDir: E2E_OUT_DIR },
    logLevel: 'silent',
  });
  const address = server.httpServer.address();
  if (!address || typeof address === 'string') throw new Error('No preview address.');
  const browser = await chromium.launch({
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  return {
    url: `http://127.0.0.1:${address.port}`,
    browser,
    async close() {
      await browser.close();
      await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
    },
  };
}
