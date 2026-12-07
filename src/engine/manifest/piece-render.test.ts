/**
 * An imported piece rendered alone (ADR 0027, manifest-player ticket 07): the player with no music,
 * from a fixed point on the piece's timeline, whole and one layer at a time, for
 * `npm run compare-piece` to hold against soundscape-skills' own render of the same stretch.
 * Writes `renders/piece-<id>.wav`, `renders/piece-<id>--<layer>.wav` and
 * `renders/piece-<id>-render.json`, and holds the whole to the audio assertions that apply to
 * recordings: numerically clean, no rhythmic repetition (unless it is all composed music, whose bars
 * repeat by design). Not peaks: as in soundscape-skills,
 * this is before any limiter, and RMS normalisation lifts a quiet take's rare loud drops over full
 * scale (Rainfall's fs-849219, −54 dBFS RMS, +34 dB); the master bus's safety limiter catches
 * them in the app, as the stream player's does there. The true peak is reported. Not clicks
 * either: rain on canvas is full of transients the detector takes for clicks (the joins are held
 * click-free in `player.test.ts`). Runs only when the tool names a piece.
 */
import { describe, expect, inject, it } from 'vitest';
import { commands } from 'vitest/browser';
import {
  assertNoPeriodicity,
  assertNumericallyClean,
  truePeak,
} from '../../testing/audio-assertions.ts';
import { testPieceFetch } from '../../testing/recorded.ts';
import { saveRender } from '../../testing/wav.ts';
import { createControlClock } from '../clock/control-clock.ts';
import { createManifestPlayer } from './player.ts';
import { PIECES } from './pieces.ts';
import { createRandomSource } from '../random/random-source.ts';

const PIECE = inject('pieceCompare');
const SECONDS = inject('pieceSeconds');
const START = inject('pieceStart');
const RATE = 48_000;
/** The player starts a run this long after it is made (`START_DELAY_SECONDS`). */
const RUN_DELAY_S = 0.1;

describe.skipIf(!PIECE)('a piece alone', () => {
  it(`renders ${PIECE}`, async () => {
    const piece = PIECES.get(PIECE);
    expect(piece, `${PIECE} is not imported`).toBeDefined();
    if (!piece?.recordings) return;
    // every layer the player can play, continuous or events
    const probe = createManifestPlayer(
      new OfflineAudioContext(2, RATE, RATE),
      createRandomSource(1),
      { every: () => undefined, dispose: () => undefined },
    );
    probe.setPiece(piece, 0);
    const playable = new Set(
      probe
        .state()
        .layers.filter((l) => !l.unsupported)
        .map((l) => l.id),
    );
    const layers = piece.manifest.layers.filter((l) => playable.has(l.id));
    const render = async (solo: string | null) => {
      const context = new OfflineAudioContext({
        numberOfChannels: 2,
        length: Math.round((SECONDS + RUN_DELAY_S) * RATE),
        sampleRate: RATE,
      });
      const player = createManifestPlayer(
        context,
        createRandomSource(1),
        createControlClock(context),
      );
      player.output.connect(context.destination);
      player.setPiece(piece, 0);
      for (const layer of layers) {
        if (solo && layer.id !== solo) player.setLayer(layer.id, { muted: true }, 0);
      }
      player.setFetch(testPieceFetch);
      player.start(START);
      const rendered = await context.startRendering();
      peakMegabytes = Math.max(peakMegabytes, player.state().peakDecodedBytes / 1e6);
      return rendered;
    };
    let peakMegabytes = 0;
    const whole = await render(null);
    const wholePeakMegabytes = peakMegabytes;
    assertNumericallyClean(whole);
    const peakDbfs = 20 * Math.log10(truePeak(whole));
    // No audible rhythm in the level from the segment grid (60 s) or a short loop. A piece of composed
    // music only (ADR 0028) repeats its bars by design, so the check would find the beat, not the
    // player: its takes' joins are the conformance tests' contiguous wraps.
    if (!piece.catalogue.every((asset) => asset.origin === 'composed')) {
      assertNoPeriodicity(whole, { min: 2, max: 90 }, undefined, { from: 5 });
    }
    await saveRender(whole, `piece-${PIECE}`, { enabled: true });
    for (const layer of layers) {
      await saveRender(await render(layer.id), `piece-${PIECE}--${layer.id}`, { enabled: true });
    }
    await commands.writeFile(
      `renders/piece-${PIECE}-render.json`,
      `${JSON.stringify(
        {
          piece: PIECE,
          start_s: START,
          seconds: SECONDS,
          // the piece's timeline reaches start_s this far into each WAV
          offset_s: RUN_DELAY_S,
          // the run's own fade-in: leave it out of measurements
          fade_in_s: 3,
          sample_rate: RATE,
          true_peak_dbfs: Number(peakDbfs.toFixed(2)),
          // the most decoded audio the player held at once, playing every layer
          peak_decoded_mb: Number(wholePeakMegabytes.toFixed(1)),
          layers: layers.map((l) => l.id),
        },
        null,
        2,
      )}\n`,
    );
  }, 1_800_000);
});
