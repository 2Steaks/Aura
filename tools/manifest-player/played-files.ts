/**
 * Which recorded audio a build plays (architecture review, candidate 1): one discovery for the
 * Vite build and `npm run upload-pieces`, after ADR 0032 made recipes the source.
 *
 * It reads the recipes (a designed Soundscape's piece), the Nature source pieces and the
 * rendered noise beds, and returns the files listed in each piece's committed `files.json`.
 * Draft pieces never ship. The build never names a compiled `*.aura.json`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '../..');

/** One encoded file, as `files.json` lists it. */
export interface PlayedFile {
  readonly url: string;
  readonly sha256: string;
  readonly bytes: number;
}

function readJson<T>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

/** A `files.json` list, skipping a draft piece. */
function filesOf(path: string): PlayedFile[] {
  const value = readJson<{ draft?: boolean; files?: PlayedFile[] }>(path);
  if (!value || value.draft === true || !Array.isArray(value.files)) return [];
  return value.files;
}

/** The piece ids the designed Soundscapes play, from their recipes. */
export function designedPieceIds(root = ROOT): string[] {
  const recipes = join(root, 'soundscapes');
  const ids = new Set<string>();
  for (const entry of readdirSync(recipes, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const recipe = readJson<{ piece?: { id?: unknown } }>(join(recipes, entry.name, 'recipe.json'));
    const id = recipe?.piece?.id;
    if (typeof id === 'string') ids.add(id);
  }
  return [...ids];
}

/** The files of every non-draft piece a designed Soundscape plays. */
export function designedPieceFiles({
  onDisk = false,
  root = ROOT,
}: { readonly onDisk?: boolean; readonly root?: string } = {}): PlayedFile[] {
  const pieces = join(root, 'src/engine/manifest/pieces');
  const publicDir = join(root, 'public');
  return designedPieceIds(root).flatMap((id) =>
    filesOf(join(pieces, id, 'files.json')).filter(
      (file) => !onDisk || existsSync(join(publicDir, file.url)),
    ),
  );
}

/** Every Nature source's piece (`nature-<source>`), fetched on demand (ADR 0029). */
export function naturePieceFiles(root = ROOT): PlayedFile[] {
  const pieces = join(root, 'src/engine/manifest/pieces');
  return readdirSync(pieces)
    .filter((id) => id.startsWith('nature-') && existsSync(join(pieces, id, 'files.json')))
    .flatMap((id) => filesOf(join(pieces, id, 'files.json')));
}

/** The rendered noise beds (ADR 0031), fetched on demand like Nature's recordings. */
export function bedFiles(root = ROOT): PlayedFile[] {
  const beds = join(root, 'src/engine/beds');
  if (!existsSync(beds)) return [];
  return readdirSync(beds)
    .filter((id) => existsSync(join(beds, id, 'files.json')))
    .flatMap((id) => filesOf(join(beds, id, 'files.json')));
}

/** Every file a build serves or uploads: designed pieces, Nature sources and beds. */
export function allPlayedFiles({ root = ROOT }: { readonly root?: string } = {}): PlayedFile[] {
  const byUrl = new Map<string, PlayedFile>();
  for (const file of [
    ...designedPieceFiles({ root }),
    ...naturePieceFiles(root),
    ...bedFiles(root),
  ]) {
    if (!byUrl.has(file.url)) byUrl.set(file.url, file);
  }
  return [...byUrl.values()];
}
