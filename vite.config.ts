import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { playwright } from '@vitest/browser-playwright';
import type { BrowserCommand } from 'vitest/node';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { appendFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';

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
 * A aura-studio piece's recordings (ADR 0027, manifest-player ticket 11) are never in git:
 * the import writes them to gitignored `public/pieces/`, and `npm run upload-pieces` puts them in a
 * Cloudflare R2 bucket served at `VITE_PIECES_BASE_URL` (its public domain, set as a build
 * variable). The build takes them from the committed `files.json` lists, never from disk: the
 * pieces a designed Soundscape plays are precached by URL and hash (on the bucket's domain when
 * set, else the app's own), so a build is the same with or without the audio. Drafts never ship.
 * `AURA_PIECES_ON_DISK=1` (the e2e build, run on clones that may lack the audio) precaches only
 * the files present.
 */
const root = dirname(new URL(import.meta.url).pathname);
interface PieceFileEntry {
  readonly url: string;
  readonly sha256: string;
}
function playedPieceFiles(): PieceFileEntry[] {
  const designed = join(root, 'src/engine/modes/soundscapes');
  const played = new Set(
    readdirSync(designed)
      .filter((name) => name.endsWith('.aura.json'))
      .map(
        (name) =>
          (JSON.parse(readFileSync(join(designed, name), 'utf8')) as { piece?: { id: string } })
            .piece?.id,
      )
      .filter((id): id is string => id !== undefined),
  );
  const onDisk = process.env.AURA_PIECES_ON_DISK === '1';
  return [...played].flatMap((id) => {
    const path = join(root, 'src/engine/manifest/pieces', id, 'files.json');
    if (!existsSync(path)) return [];
    const list = JSON.parse(readFileSync(path, 'utf8')) as {
      draft: boolean;
      files: PieceFileEntry[];
    };
    if (list.draft) return [];
    return list.files.filter((file) => !onDisk || existsSync(join(root, 'public', file.url)));
  });
}
const pieceFiles = playedPieceFiles();

/**
 * Nature's sources (ADR 0029): each grid source's piece, `nature-<source>`, is not precached. The
 * worker caches each chunk the first time it plays (`runtimeCaching` below), so a source the
 * listener has visited plays offline and one they haven't costs nothing to install.
 */
function naturePieceFiles(): PieceFileEntry[] {
  const pieces = join(root, 'src/engine/manifest/pieces');
  return readdirSync(pieces)
    .filter((id) => id.startsWith('nature-') && existsSync(join(pieces, id, 'files.json')))
    .flatMap((id) => {
      const list = JSON.parse(readFileSync(join(pieces, id, 'files.json'), 'utf8')) as {
        draft: boolean;
        files: PieceFileEntry[];
      };
      return list.draft ? [] : list.files;
    });
}
const natureFiles = naturePieceFiles();

/**
 * The rendered noise beds (ADR 0031): never precached; the worker caches each chunk as it first
 * plays (`runtimeCaching` below), like Nature's recordings.
 */
function bedFileEntries(): PieceFileEntry[] {
  const beds = join(root, 'src/engine/beds');
  if (!existsSync(beds)) return [];
  return readdirSync(beds)
    .filter((id) => existsSync(join(beds, id, 'files.json')))
    .flatMap((id) => {
      const list = JSON.parse(readFileSync(join(beds, id, 'files.json'), 'utf8')) as {
        files: PieceFileEntry[];
      };
      return list.files;
    });
}
const bedFiles = bedFileEntries();
/** The bucket's public base URL, ending in `/`, or '' to serve the pieces from the app. */
const rawPiecesBase = process.env.VITE_PIECES_BASE_URL ?? '';
const piecesBase =
  rawPiecesBase && !rawPiecesBase.endsWith('/') ? `${rawPiecesBase}/` : rawPiecesBase;

/**
 * After a build: `dist/pieces/` holds the played pieces' files only, those on disk, when the app
 * serves them itself (development, e2e); none when they come from R2.
 */
const piecesInDist = {
  name: 'aura-pieces',
  apply: 'build' as const,
  closeBundle() {
    const out = join(root, process.env.AURA_OUT_DIR ?? 'dist');
    rmSync(join(out, 'pieces'), { recursive: true, force: true });
    if (piecesBase) return;
    for (const { url } of [...pieceFiles, ...natureFiles, ...bedFiles]) {
      const from = join(root, 'public', url);
      if (!existsSync(from)) continue;
      mkdirSync(dirname(join(out, url)), { recursive: true });
      copyFileSync(from, join(out, url));
    }
  },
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
    // A piece's recordings are never in git (ADR 0027): precached from files.json, not dist/.
    globIgnores: ['pieces/**', 'beds/**'],
    additionalManifestEntries: pieceFiles.map(({ url, sha256 }) => ({
      url: `${piecesBase}${url}`,
      revision: sha256,
    })),
    // A piece's recordings are a few MB each (budget 15 MB a piece).
    maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
    // Nature's recordings, cached as they first play (ADR 0029). Names carry the content hash, so a
    // cached chunk is never stale; nothing expires, as a precached piece doesn't.
    runtimeCaching: [
      {
        urlPattern: /\/pieces\/nature-[a-z]+\/[^/]+\.mp3$/,
        handler: 'CacheFirst',
        options: {
          cacheName: 'aura-nature-recordings',
          cacheableResponse: { statuses: [200] },
        },
      },
      // The rendered noise beds (ADR 0031): fetched on demand, never precached.
      {
        urlPattern: /\/beds\/[^/]+\/[^/]+\.mp3$/,
        handler: 'CacheFirst',
        options: {
          cacheName: 'aura-noise-beds',
          cacheableResponse: { statuses: [200] },
        },
      },
    ],
    cleanupOutdatedCaches: true,
    skipWaiting: false,
    clientsClaim: false,
    navigateFallback: 'index.html',
  },
});

export default defineConfig(({ command, mode }) => ({
  plugins: [react(), ...(command === 'build' && mode !== 'test' ? [pwa, piecesInDist] : [])],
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
      // A piece rendered alone for the comparison with aura-studio (`npm run compare-piece`).
      pieceCompare: process.env.AURA_PIECE_COMPARE ?? '',
      natureAb: process.env.AURA_NATURE_AB ?? '',
      pieceSeconds: Number(process.env.AURA_PIECE_SECONDS ?? 600),
      pieceStart: Number(process.env.AURA_PIECE_START ?? 1000),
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
