/**
 * A Nature source's blind A/B (ADR 0029, recorded-nature tickets 04-12): the source soloed through
 * the engine in Relax, where Nature plays, once as its recording and once as its synthesis, from
 * two Seeds (two stretches of the recording's cycle). Writes
 * `renders/nature-ab-<source>-<recorded|synthesised>-seed-<n>.wav` for aura-studio's `abtest`.
 * Runs only when `AURA_NATURE_AB=<source>` names one (with `AURA_WRITE_RENDERS=1`).
 */
import { describe, expect, inject, it } from 'vitest';
import { assertNumericallyClean } from '../testing/audio-assertions.ts';
import { testPieceFetch } from '../testing/recorded.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { natureRecordings } from '../engine/asset-manifests.ts';
import {
  createEngine,
  createRandomSource,
  LAYER_IDS,
  loadEngineWorklets,
  MODE_DEFINITIONS,
  NATURE_GRID,
  PRESETS,
  type NatureSourceId,
} from '../engine/index.ts';

const SOURCE = inject('natureAb') as NatureSourceId | '';
const SECONDS = 150;

const centre = (id: NatureSourceId) => {
  const row = NATURE_GRID.findIndex((each) => each.includes(id));
  return { x: (NATURE_GRID[row]?.indexOf(id) ?? 0) / 2, y: row / 2 };
};

describe.skipIf(!SOURCE)('a Nature source, recorded and synthesised', () => {
  it.each([1, 2])(
    `renders ${SOURCE} both ways, seed %i`,
    async (seed) => {
      const id = SOURCE as NatureSourceId;
      expect(natureRecordings()[id], `${id} has no imported nature-${id} piece`).toBeDefined();
      for (const recorded of [true, false]) {
        const context = offlineContext(SECONDS);
        expect((await loadEngineWorklets(context)).all).toBe(true);
        const engine = createEngine({
          context,
          random: createRandomSource(seed),
          presets: PRESETS,
          modes: MODE_DEFINITIONS,
          ...(recorded ? {} : { natureRecordings: {} }),
        });
        engine.setRecordingFetch(testPieceFetch);
        engine.setMode('relax');
        for (const layer of LAYER_IDS) engine.setLayerLevel(layer, 0);
        engine.setNature({ ...centre(id), level: 1 });
        engine.start();
        const rendered = await context.startRendering();
        assertNumericallyClean(rendered);
        await saveRender(
          rendered,
          `nature-ab-${id}-${recorded ? 'recorded' : 'synthesised'}-seed-${seed}`,
        );
      }
    },
    600_000,
  );
});
