/**
 * Piece audio on Cloudflare R2 (ADR 0027, manifest-player ticket 11):
 * `npm run upload-pieces [-- --check | --prune [--yes]] [--local]`.
 *
 * A piece's recordings are never in git. They live in an R2 bucket (`AURA_PIECES_BUCKET`), served
 * at its public domain, which the app is built with (`VITE_PIECES_BASE_URL`). This puts the files
 * of every piece a designed Soundscape plays (those the build precaches, from the committed
 * `files.json` lists) in the bucket, before a deploy:
 *
 * - default: checks each file is in `public/pieces/` with its sha256 (run `npm run import-piece`
 *   on a machine with aura-studio's cache otherwise), then uploads with `wrangler` what the
 *   bucket lacks, at the same path (`pieces/<id>/…`), cached for good (names carry the content
 *   hash). The bucket keeps a list of what it holds, `pieces/index.json`, as wrangler can't list.
 * - `--check`: after the deploy, asks the bucket's public domain for every file (HEAD, with the
 *   app's origin, `AURA_URL`, so a missing CORS rule shows too). A file the service worker can't
 *   fetch stops it installing, so the update would never arrive.
 * - `--prune`: lists what the bucket holds that no current Soundscape plays; with `--yes`,
 *   deletes it. Run it only once the previous deploy's service worker has had time to go.
 * - `--local`: against wrangler's local R2 (`.wrangler/`), to try it out.
 *
 * Once: `npx wrangler login` (or `CLOUDFLARE_API_TOKEN`). Upload first, then deploy, then
 * `--check`. Keep the bucket name and domains out of the repo.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPiecePackage, type PieceFile } from '../../src/engine/manifest/piece-package.ts';

const ROOT = join(import.meta.dirname, '../..');
const DESIGNED = join(ROOT, 'soundscapes');
const PIECES = join(ROOT, 'src/engine/manifest/pieces');
const BEDS = join(ROOT, 'src/engine/beds');
const AUDIO = join(ROOT, 'public');
const INDEX = 'pieces/index.json';
const WRANGLER = ['--yes', 'wrangler@4'];
const IMMUTABLE = 'public, max-age=31536000, immutable';

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

/**
 * The files of every non-draft piece a designed Soundscape plays (what the build precaches) and of
 * every Nature source's piece (`nature-<source>`, fetched on demand, ADR 0029).
 */
export function playedFiles(): PieceFile[] {
  const nature = readdirSync(PIECES).filter((id) => id.startsWith('nature-'));
  const ids = new Set(
    [...nature, ...readdirSync(DESIGNED)]
      .filter(
        (name) => name.startsWith('nature-') || existsSync(join(DESIGNED, name, 'recipe.json')),
      )
      .flatMap((name) => {
        if (name.startsWith('nature-')) return [name];
        const recipe = JSON.parse(readFileSync(join(DESIGNED, name, 'recipe.json'), 'utf8')) as {
          piece?: { id: string };
        };
        return recipe.piece ? [recipe.piece.id] : [];
      }),
  );
  const pieces = [...ids].flatMap((id) => {
    const folder = join(PIECES, id);
    const read = (name: string) => JSON.parse(readFileSync(join(folder, `${name}.json`), 'utf8'));
    const loaded = loadPiecePackage(id, {
      manifest: read('manifest'),
      catalogue: read('catalogue'),
      files: read('files'),
    });
    if (!loaded.piece) {
      fail(`pieces/${id}: ${loaded.problems.join('; ')}`);
    }
    return loaded.piece.draft ? [] : loaded.piece.files;
  });
  // The rendered noise beds (ADR 0031), on demand like Nature's recordings.
  const beds = existsSync(BEDS)
    ? readdirSync(BEDS).flatMap((id) => {
        const path = join(BEDS, id, 'files.json');
        if (!existsSync(path)) return [];
        return (JSON.parse(readFileSync(path, 'utf8')) as { files: PieceFile[] }).files;
      })
    : [];
  return [...pieces, ...beds];
}

const args = process.argv.slice(2);
const where = args.includes('--local') ? '--local' : '--remote';
const files = playedFiles();

/** `wrangler r2 object …` on the bucket; its output, or null when it fails and `quiet`. */
function r2(command: string[], quiet = false): string | null {
  const result = spawnSync('npx', [...WRANGLER, 'r2', 'object', ...command, where], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (result.status === 0) return result.stdout;
  if (quiet) return null;
  fail(`wrangler r2 object ${command[0]}: ${result.stderr || result.error}`);
}

if (args.includes('--check')) {
  const base = process.env.VITE_PIECES_BASE_URL ?? fail('VITE_PIECES_BASE_URL is not set');
  const origin = process.env.AURA_URL;
  const problems: string[] = [];
  for (const { url } of files) {
    const response = await fetch(new URL(url, base.endsWith('/') ? base : `${base}/`), {
      method: 'HEAD',
      headers: origin ? { Origin: origin } : {},
    });
    if (!response.ok) problems.push(`${url}: ${response.status}`);
    else if (origin) {
      const allowed = response.headers.get('access-control-allow-origin');
      if (allowed !== '*' && allowed !== origin) {
        problems.push(`${url}: no CORS for ${origin} (the bucket's CORS policy)`);
      }
    }
  }
  if (problems.length) fail(`not servable from ${base}:\n  ${problems.join('\n  ')}`);
  console.log(`✓ all ${files.length} piece files are served by ${base}`);
  process.exit(0);
}

const bucket = process.env.AURA_PIECES_BUCKET ?? fail('AURA_PIECES_BUCKET is not set');
const work = mkdtempSync(join(tmpdir(), 'aura-pieces-'));

/** What the bucket holds, by its own list (empty before the first upload). */
function held(): Map<string, string> {
  const raw = r2(['get', `${bucket}/${INDEX}`, '--pipe'], true);
  if (!raw) return new Map();
  const list = JSON.parse(raw) as { files: { url: string; sha256: string }[] };
  return new Map(list.files.map((each) => [each.url, each.sha256]));
}

function writeIndex(index: Map<string, string>): void {
  const path = join(work, 'index.json');
  const list = [...index].sort().map(([url, sha256]) => ({ url, sha256 }));
  writeFileSync(path, `${JSON.stringify({ files: list }, null, 1)}\n`);
  r2([
    'put',
    `${bucket}/${INDEX}`,
    '--file',
    path,
    '--content-type',
    'application/json',
    '--cache-control',
    'no-cache',
  ]);
}

const index = held();

if (args.includes('--prune')) {
  const wanted = new Set(files.map((file) => file.url));
  const stale = [...index.keys()].filter((url) => !wanted.has(url));
  if (!stale.length) {
    console.log('nothing to prune');
    process.exit(0);
  }
  console.log(`no current Soundscape plays:\n  ${stale.join('\n  ')}`);
  if (!args.includes('--yes')) {
    console.log('\nrun again with --yes to delete them');
    process.exit(0);
  }
  for (const url of stale) {
    r2(['delete', `${bucket}/${url}`]);
    index.delete(url);
  }
  writeIndex(index);
  console.log(`deleted ${stale.length}`);
  process.exit(0);
}

const problems = files.flatMap(({ url, sha256 }) => {
  const path = join(AUDIO, url);
  if (!existsSync(path)) return [`${url}: not in public/ (npm run import-piece)`];
  const actual = createHash('sha256').update(readFileSync(path)).digest('hex');
  return actual === sha256 ? [] : [`${url}: sha256 differs from files.json (import again)`];
});
if (problems.length) fail(problems.join('\n  '));
if (!files.length) {
  console.log('no Soundscape plays a piece: nothing to upload');
  process.exit(0);
}
const missing = files.filter((file) => index.get(file.url) !== file.sha256);
for (const [n, { url, sha256 }] of missing.entries()) {
  console.log(`  ${n + 1}/${missing.length} ${url}`);
  r2([
    'put',
    `${bucket}/${url}`,
    '--file',
    join(AUDIO, url),
    '--content-type',
    'audio/mpeg',
    '--cache-control',
    IMMUTABLE,
  ]);
  index.set(url, sha256);
}
if (missing.length) writeIndex(index);
const megabytes = files.reduce((sum, file) => sum + file.bytes, 0) / 1024 / 1024;
console.log(
  `✓ ${files.length} piece files (${megabytes.toFixed(1)} MB) in ${bucket}` +
    (missing.length ? `, ${missing.length} uploaded now` : ', nothing new'),
);
