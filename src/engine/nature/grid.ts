/**
 * The Nature blender's grid (ADR 0019): nine sources on a 3×3 grid and one marker. The marker
 * always sits inside one 2×2 cell of neighbouring sources, so at most four sound at once, and
 * those four blend on equal-power curves (bilinear weights, square-rooted), so the blend keeps
 * a constant power as the marker moves.
 *
 * The layout is designed so that each 2×2 cell is a believable place:
 *
 *   Birds     Brook     Rain        top left:     daytime woodland
 *   Branches  Wind      Thunder     top right:    a storm over the stream
 *   Bonfire   Crickets  Waves       bottom left:  a night camp in the trees
 *                                   bottom right: a night coast, a storm far off
 *
 * Wind sits in the centre because it blends with everything and belongs to all four cells.
 * Going down the rows moves from day, through weather, to night.
 */
import type { Range } from '../range.ts';

export const NATURE_SOURCES = [
  'birds',
  'brook',
  'rain',
  'branches',
  'wind',
  'thunder',
  'bonfire',
  'crickets',
  'waves',
] as const;

export type NatureSourceId = (typeof NATURE_SOURCES)[number];

/** The grid in rows, top to bottom; `NATURE_SOURCES` is the same order read row by row. */
export const NATURE_GRID: readonly (readonly NatureSourceId[])[] = [
  ['birds', 'brook', 'rain'],
  ['branches', 'wind', 'thunder'],
  ['bonfire', 'crickets', 'waves'],
];

/**
 * The sources the engine can synthesise so far; the others have a place on the grid but stay
 * silent. A source's listening check is tracked in the development status, and one that fails
 * it leaves this set until it is reworked (ADR 0019).
 */
export const AVAILABLE_NATURE_SOURCES: ReadonlySet<NatureSourceId> = new Set([
  'birds',
  'brook',
  'branches',
  'rain',
  'wind',
  'thunder',
  'bonfire',
  'crickets',
  'waves',
]);

/**
 * Where the marker is and how loud nature is. `x` runs left to right and `y` top to bottom,
 * both 0–1, with the cell centres at 0, 0.5 and 1. `level` is 0–1 through the level taper.
 */
export interface NatureBlend {
  readonly x: number;
  readonly y: number;
  readonly level: number;
}

export const NATURE_POSITION: Range = { min: 0, max: 1 };
export const NATURE_LEVEL: Range = { min: 0, max: 1 };
/** A first blend with no level of its own given: present, below the music. */
export const DEFAULT_NATURE_LEVEL = 0.6;

export type NatureWeights = Readonly<Record<NatureSourceId, number>>;

export const SILENT_WEIGHTS: NatureWeights = Object.fromEntries(
  NATURE_SOURCES.map((id) => [id, 0]),
) as Record<NatureSourceId, number>;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Which of the two cells along one axis `t` falls in, and how far across it, 0–1. */
function axis(t: number): { readonly cell: number; readonly across: number } {
  const scaled = clamp01(t) * 2;
  const cell = Math.min(1, Math.floor(scaled));
  return { cell, across: scaled - cell };
}

/**
 * Each source's gain for a marker position: the square root of its bilinear weight, so the
 * squares sum to 1. At most the four sources around the marker are non-zero; at a source's
 * own centre it alone is at 1. Non-finite coordinates count as the centre.
 */
export function natureWeights(x: number, y: number): NatureWeights {
  const column = axis(Number.isFinite(x) ? x : 0.5);
  const row = axis(Number.isFinite(y) ? y : 0.5);
  const weights: Record<NatureSourceId, number> = { ...SILENT_WEIGHTS };
  for (const [dr, wy] of [
    [0, 1 - row.across],
    [1, row.across],
  ] as const) {
    for (const [dc, wx] of [
      [0, 1 - column.across],
      [1, column.across],
    ] as const) {
      const id = NATURE_GRID[row.cell + dr]?.[column.cell + dc];
      if (id) weights[id] += wx * wy;
    }
  }
  for (const id of NATURE_SOURCES) weights[id] = Math.sqrt(weights[id]);
  return weights;
}

/** A blend with every value clamped to its range, or null when any value is non-finite. */
export function clampNatureBlend(blend: NatureBlend): NatureBlend | null {
  const { x, y, level } = blend;
  if (![x, y, level].every(Number.isFinite)) return null;
  return { x: clamp01(x), y: clamp01(y), level: clamp01(level) };
}
