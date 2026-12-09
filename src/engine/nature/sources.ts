/**
 * The Nature sources' catalogue (architecture review): one place decides what each source on
 * the grid is. A source is either a recording (`nature-<source>`, ADR 0029) or its synthesis
 * (ADR 0021); a recording wins where the build has one. The bus consumes these definitions and
 * keeps only mixing and lifecycle, `recordings.ts` keeps piece discovery, and `grid.ts` keeps
 * the geometry and weights.
 */
import type { Piece } from '../manifest/player.ts';
import { buildBonfire } from './bonfire.ts';
import { buildCrickets } from './crickets.ts';
import { NATURE_SOURCES, type NatureSourceId } from './grid.ts';
import { natureRecordings, type NatureRecordings } from './recordings.ts';
import type { NatureSourceBuilder } from './source.ts';
import { buildThunder } from './thunder.ts';
import { buildWaves } from './waves.ts';
import { buildWind } from './wind.ts';

/** The synthesised sources: the builders this build has. */
const BUILDERS: Readonly<Partial<Record<NatureSourceId, NatureSourceBuilder>>> = {
  wind: buildWind,
  thunder: buildThunder,
  bonfire: buildBonfire,
  crickets: buildCrickets,
  waves: buildWaves,
};

/** The sources the engine can synthesise. A recording wins where one exists (ADR 0029). */
export const SYNTHESISED_NATURE_SOURCES: ReadonlySet<NatureSourceId> = new Set(
  Object.keys(BUILDERS) as NatureSourceId[],
);

/** What a source on the grid is. */
export type NatureSourceDefinition =
  | {
      readonly id: NatureSourceId;
      readonly kind: 'synthesised';
      readonly build: NatureSourceBuilder;
    }
  | {
      readonly id: NatureSourceId;
      readonly kind: 'recorded';
      readonly piece: Piece;
    };

/**
 * Every source that can play, by id, in grid order: its recording where it has one, else its
 * synthesis. A source with neither is left out, so the bus never builds a silent voice for it.
 */
export function natureSources(
  recordings: NatureRecordings = natureRecordings(),
): ReadonlyMap<NatureSourceId, NatureSourceDefinition> {
  const catalogue = new Map<NatureSourceId, NatureSourceDefinition>();
  for (const id of NATURE_SOURCES) {
    const piece = recordings[id];
    if (piece) {
      catalogue.set(id, { id, kind: 'recorded', piece });
      continue;
    }
    const build = BUILDERS[id];
    if (build) catalogue.set(id, { id, kind: 'synthesised', build });
  }
  return catalogue;
}
