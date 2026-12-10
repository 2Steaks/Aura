/**
 * The Nature blender's grid (ADR 0021): nine sources on a 3×3 grid and one marker. The marker
 * always sits inside one 2×2 cell of neighbouring sources, so at most four sound at once, and
 * those four blend on equal-power curves (bilinear weights, square-rooted), so the blend keeps
 * a constant power as the marker moves.
 *
 * The layout is the owner's design (2026-12-10); each 2×2 cell is a believable place:
 *
 *   Lake      Leaves    Morning     top left:     a lakeside camp in a breeze
 *   Fire      Wind      Rain        top right:    a woodland morning in the rain
 *   Night     Thunder   Ocean       bottom left:  a fire on a windy night, thunder far off
 *                                   bottom right: a coast in a storm
 *
 * Wind sits in the centre because it blends with everything and belongs to all four cells.
 * The ids keep the sounds they were built for; the listener sees the product labels in
 * `NATURE_NAMES` (brook is Lake, birds is Morning, crickets is Night, waves is Ocean).
 */
import type { Range } from '../range.ts';

export const NATURE_SOURCES = [
  'brook',
  'leaves',
  'birds',
  'bonfire',
  'wind',
  'rain',
  'crickets',
  'thunder',
  'waves',
] as const;

export type NatureSourceId = (typeof NATURE_SOURCES)[number];

/** The grid in rows, top to bottom; `NATURE_SOURCES` is the same order read row by row. */
export const NATURE_GRID: readonly (readonly NatureSourceId[])[] = [
  ['brook', 'leaves', 'birds'],
  ['bonfire', 'wind', 'rain'],
  ['crickets', 'thunder', 'waves'],
];

/**
 * The sources on offer: each synthesised (ADR 0021) or played from a signed-off recording (ADR
 * 0029); `recorded-source.test.ts` holds every one to having one or the other. A source's listening
 * check is tracked in the development status, and one that fails it leaves this set until it is
 * reworked.
 */
export const AVAILABLE_NATURE_SOURCES: ReadonlySet<NatureSourceId> = new Set([
  'birds',
  'brook',
  'leaves',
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

/**
 * A designed nature scene (ADR 0024): a fixed mix of sources, each 0–1 by amplitude, and how
 * loud the scene sits (`level`, 0–1 through the level taper). A Soundscape that carries one
 * plays it in place of the listener's blend.
 */
export interface NatureScene {
  readonly mix: Readonly<Partial<Record<NatureSourceId, number>>>;
  readonly level: number;
}

/** A scene plays at most this many sources, the same budget as a blend on the grid. */
export const MAX_SCENE_SOURCES = 4;

/**
 * A scene's weights: its strongest `MAX_SCENE_SOURCES` sources (by the given mix, ignoring
 * unknown, unavailable, non-finite or non-positive entries), scaled so their squares sum to 1,
 * as a blend on the grid does, so a scene and a blend at the same level sit equally loud.
 */
export function sceneWeights(mix: NatureScene['mix']): NatureWeights {
  const kept = NATURE_SOURCES.filter((id) => AVAILABLE_NATURE_SOURCES.has(id))
    .map((id) => [id, mix[id] ?? 0] as const)
    .filter(([, value]) => Number.isFinite(value) && value > 0)
    .sort(([, a], [, b]) => b - a)
    .slice(0, MAX_SCENE_SOURCES);
  const power = Math.sqrt(kept.reduce((sum, [, value]) => sum + value * value, 0));
  const weights: Record<NatureSourceId, number> = { ...SILENT_WEIGHTS };
  for (const [id, value] of kept) weights[id] = value / power;
  return weights;
}

/** A blend with every value clamped to its range, or null when any value is non-finite. */
export function clampNatureBlend(blend: NatureBlend): NatureBlend | null {
  const { x, y, level } = blend;
  if (![x, y, level].every(Number.isFinite)) return null;
  return { x: clamp01(x), y: clamp01(y), level: clamp01(level) };
}
