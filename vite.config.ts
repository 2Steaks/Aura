import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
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

export default defineConfig({
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  test: {
    include: ['src/**/*.test.{ts,tsx}'],
    // Long offline renders take well over the defaults (30 s for hooks, 15 s for tests) when
    // the whole suite renders concurrently; files that need more set their own.
    hookTimeout: 120_000,
    testTimeout: 60_000,
    // Opt-in WAV export of test renders (see src/testing/wav.ts and `npm run test:renders`).
    provide: { writeRenders: process.env.AURA_WRITE_RENDERS === '1' },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
      commands: { appendRenderChunk },
    },
  },
});
