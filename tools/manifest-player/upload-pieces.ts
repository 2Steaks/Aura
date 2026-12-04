/**
 * Piece audio on deploy (ADR 0027, manifest-player ticket 11):
 * `npm run upload-pieces [-- --check | --prune [--yes]]`.
 *
 * A piece's recordings are never in git, so Coolify's image never has them: nginx serves them from
 * a volume at `/pieces/`. This copies the files of every piece a designed Soundscape plays (those
 * the build precaches, from the committed `files.json` lists) to that volume, before a deploy:
 *
 * - default: checks each file is in `public/pieces/` with its sha256 (run `npm run import-piece`
 *   on a machine with soundscape-skills' cache otherwise), then copies what the host lacks with
 *   rsync to `AURA_PIECES_TARGET` (e.g. `user@host:/data/aura-pieces/`, or a local folder). Names
 *   carry the content hash, so nothing is ever overwritten.
 * - `--check`: after the deploy, asks the live site (`AURA_URL`, e.g. `https://aura.example`) for
 *   every file (HEAD). A missing one would stop the new service worker installing.
 * - `--prune`: lists the files on the volume no current Soundscape plays; with `--yes`, deletes
 *   them. Run it only once the previous deploy's service worker has had time to go (the files of
 *   the build before are what an installed worker may still precache).
 *
 * Upload first, then deploy, then `--check`.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');
const DESIGNED = join(ROOT, 'src/engine/modes/soundscapes');
const PIECES = join(ROOT, 'src/engine/manifest/pieces');
const AUDIO = join(ROOT, 'public');

interface PieceFile {
  readonly url: string;
  readonly sha256: string;
  readonly bytes: number;
}

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

/** The files of every non-draft piece a designed Soundscape plays: what the build precaches. */
export function playedFiles(): PieceFile[] {
  const ids = new Set(
    readdirSync(DESIGNED)
      .filter((name) => name.endsWith('.aura.json'))
      .flatMap((name) => {
        const file = JSON.parse(readFileSync(join(DESIGNED, name), 'utf8')) as {
          piece?: { id: string };
        };
        return file.piece ? [file.piece.id] : [];
      }),
  );
  return [...ids].flatMap((id) => {
    const list = JSON.parse(readFileSync(join(PIECES, id, 'files.json'), 'utf8')) as {
      draft: boolean;
      files: PieceFile[];
    };
    return list.draft ? [] : list.files;
  });
}

/** `user@host:/path/` → ssh destination and path; a local folder → null. */
function remote(target: string): { host: string; path: string } | null {
  const match = /^([^/:]+):(.*)$/.exec(target);
  return match ? { host: match[1] as string, path: match[2] as string } : null;
}

function run(command: string, args: string[], input?: string): string {
  const result = spawnSync(command, args, { input, encoding: 'utf8' });
  if (result.status !== 0) fail(`${command} ${args.join(' ')}: ${result.stderr || result.error}`);
  return result.stdout;
}

const args = process.argv.slice(2);
const files = playedFiles();
const relative = files.map((file) => file.url.replace(/^pieces\//, ''));

if (args.includes('--check')) {
  const site = process.env.AURA_URL ?? fail('AURA_URL is not set (the live site, e.g. https://…)');
  const missing: string[] = [];
  for (const { url } of files) {
    const response = await fetch(new URL(url, site.endsWith('/') ? site : `${site}/`), {
      method: 'HEAD',
    });
    if (!response.ok) missing.push(`${url} (${response.status})`);
  }
  if (missing.length) fail(`missing on ${site}:\n  ${missing.join('\n  ')}`);
  console.log(`✓ all ${files.length} piece files are served by ${site}`);
  process.exit(0);
}

const target = process.env.AURA_PIECES_TARGET;
if (!target) fail('AURA_PIECES_TARGET is not set (e.g. user@host:/data/aura-pieces/)');

if (args.includes('--prune')) {
  const where = remote(target);
  const listing = where
    ? run('ssh', [where.host, 'cd', where.path, '&&', 'find', '.', '-type', 'f'])
    : run('find', [target, '-type', 'f']);
  const base = where ? '.' : target.replace(/\/$/, '');
  const present = listing
    .split('\n')
    .filter(Boolean)
    .map((path) => path.slice(base.length + 1));
  const wanted = new Set(relative);
  const stale = present.filter((path) => !wanted.has(path));
  if (!stale.length) {
    console.log('nothing to prune');
    process.exit(0);
  }
  console.log(`no current Soundscape plays:\n  ${stale.join('\n  ')}`);
  if (!args.includes('--yes')) {
    console.log('\nrun again with --yes to delete them');
    process.exit(0);
  }
  if (where) run('ssh', [where.host, 'cd', where.path, '&&', 'rm', '--', ...stale]);
  else for (const path of stale) run('rm', ['--', join(target, path)]);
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
run(
  'rsync',
  [
    '-a',
    '--ignore-existing',
    '--itemize-changes',
    '--files-from=-',
    join(AUDIO, 'pieces/'),
    target,
  ],
  `${relative.join('\n')}\n`,
);
const megabytes = files.reduce((sum, file) => sum + file.bytes, 0) / 1024 / 1024;
console.log(`✓ ${files.length} piece files (${megabytes.toFixed(1)} MB) are on ${target}`);
