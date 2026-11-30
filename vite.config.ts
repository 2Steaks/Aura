import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { playwright } from '@vitest/browser-playwright';
import type { BrowserCommand } from 'vitest/node';
import { readFileSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';

/**
 * Appends base64 data to a file under `renders/` (src/testing/wav.ts). A long render's WAV is
 * larger than one browser-to-Node message may be, so it is written in chunks; Vitest's own
 * `writeFile` can only replace a file. Refuses any path outside `renders/`.
 */
const appendRenderChunk: BrowserCommand<[path: string, base64: string]> = async (
  { project },
  path,
  base64,
) => {
  const root = resolve(project.config.root, 'renders');
  const target = resolve(project.config.root, path);
  if (!target.startsWith(root + sep))
    throw new Error(`Refusing to write outside renders/: ${path}`);
  await appendFile(target, Buffer.from(base64, 'base64'));
};

/** The app's version, from package.json, written into personal-data exports. */
const { version } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
) as {
  version: string;
};

/**
 * The offline app shell (handoff 6): a service worker generated at build time that precaches
 * every built file (scripts, styles, fonts, icons, the AudioWorklet module), so after the first
 * visit AURA opens and plays with no network. It never takes over on its own (no skipWaiting):
 * the app offers an update only while nothing is playing (src/app/pwa.ts).
 */
const pwa = VitePWA({
  registerType: 'prompt',
  // Registered by the app itself (src/app/pwa.ts): no extra runtime code.
  injectRegister: false,
  includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
  manifest: {
    name: 'AURA',
    short_name: 'AURA',
    description: 'Generative ambient sound that evolves slowly, made on your device.',
    lang: 'en-GB',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#060914',
    theme_color: '#060914',
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    // mp3: the beat's recorded hits (ADR 0022), about 1.2 MB, and the recorded stems (ADR 0025),
    // at most 5 MB a Soundscape, so both play offline too.
    globPatterns: ['**/*.{js,css,html,woff2,png,svg,webmanifest,mp3}'],
    cleanupOutdatedCaches: true,
    skipWaiting: false,
    clientsClaim: false,
    navigateFallback: 'index.html',
  },
});

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), ...(command === 'build' && mode !== 'test' ? [pwa] : [])],
  define: {
    __APP_VERSION__: JSON.stringify(version),
    // A build stamp (e2e: two builds of one version must differ, to test updating).
    __APP_BUILD__: JSON.stringify(process.env.AURA_BUILD ?? ''),
  },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // Long offline renders take well over the defaults (30 s for hooks, 15 s for tests) when
    // the whole suite renders concurrently; files that need more set their own.
    hookTimeout: 120_000,
    testTimeout: 60_000,
    // Opt-in WAV export of test renders (see src/testing/wav.ts and `npm run test:renders`).
    provide: {
      writeRenders: process.env.AURA_WRITE_RENDERS === '1',
      // The slow QA audit (`npm run audit`): full sweeps instead of their fast subsets.
      audit: process.env.AURA_AUDIT === '1',
      // Audition renders for the refinement pass (`npm run audition`).
      audition: process.env.AURA_AUDITION === '1',
      // One designed Soundscape's preview render (`npm run soundscape`): its Preset id, or ''.
      preview: process.env.AURA_PREVIEW ?? '',
      previewSeconds: Number(process.env.AURA_PREVIEW_SECONDS ?? 120),
    },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      commands: { appendRenderChunk },
    },
  },
}));
