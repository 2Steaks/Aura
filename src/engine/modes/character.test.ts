/**
 * Each Mode, in every Preset, keeps its character over time and space (refinement, handoff 8, tickets 05–06):
 * over a long render it never loops, its spectral envelope holds throughout, and at maximum
 * movement its image stays wide but mono-safe, with the sub-bass centred. Fast: 3 minutes on
 * Seed 1; `npm run audit`: 10 minutes on Seeds 1 and 2. Texture timing (irregular onsets with a
 * minimum gap) is `src/engine/director/cues.test.ts`.
 */
import { describe, expect, inject, it } from 'vitest';
import {
  assertNoRepetition,
  assertNumericallyClean,
  bandProfile,
  bandShare,
  LISTENING_BANDS,
  monoLossDb,
  stereoImage,
} from '../../testing/audio-assertions.ts';
import { offlineContext, SAMPLE_RATE } from '../../testing/render-harness.ts';
import { withRecorded } from '../../testing/recorded.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  MODE_DEFINITIONS,
  PRESETS,
  type ModePreset,
} from '../index.ts';
import { acceptanceFor } from './acceptance.ts';

const AUDIT = inject('audit');
const SECONDS = AUDIT ? 600 : 180;
const SEEDS = AUDIT ? [1, 2] : [1];
/** The mono fold-down may lose at most this much level (dB). */
const MAX_MONO_LOSS_DB = 2;
/** Inter-channel correlation floor at maximum movement: wide, never phasey. */
const MIN_CORRELATION = 0.3;
/** In the sub band (below 60 Hz) the channels are as one: a single speaker or an earbud loses no bass. */
const MIN_SUB_CORRELATION = 0.95;
/**
 * Below this share of the energy, the sub band holds too little to lose: rain alone puts 0.4%
 * there, as uncorrelated hiss (0.949), and a speaker that folds it to mono loses nothing heard.
 */
const MIN_SUB_SHARE_TO_CHECK = 0.01;

/** Flagships keep their Mode's name in test titles; further Presets show their id. */
const nameOf = (preset: ModePreset) => (preset.id.endsWith('.flagship') ? preset.mode : preset.id);

async function render(preset: ModePreset, seed: number, movement = 0.5) {
  const context = offlineContext(SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(preset.mode, preset.id);
  await withRecorded(engine, context, preset);
  engine.setMacro('movement', movement);
  engine.start();
  const rendered = await context.startRendering();
  assertNumericallyClean(rendered);
  return rendered;
}

/** The left/right correlation of the signal below `hz`, from an offline low-pass. */
async function lowCorrelation(buffer: AudioBuffer, hz: number): Promise<number> {
  const context = new OfflineAudioContext(2, buffer.length, SAMPLE_RATE);
  const source = new AudioBufferSourceNode(context, { buffer });
  const first = new BiquadFilterNode(context, { type: 'lowpass', frequency: hz, Q: 0.7 });
  const second = new BiquadFilterNode(context, { type: 'lowpass', frequency: hz, Q: 0.7 });
  source.connect(first).connect(second).connect(context.destination);
  source.start();
  const low = await context.startRendering();
  const [left, right] = [low.getChannelData(0), low.getChannelData(1)];
  let lr = 0;
  let ll = 0;
  let rr = 0;
  for (let i = Math.round((FADE_IN_SECONDS + 2) * SAMPLE_RATE); i < left.length; i++) {
    const [l, r] = [left[i] ?? 0, right[i] ?? 0];
    lr += l * r;
    ll += l * l;
    rr += r * r;
  }
  return lr / Math.sqrt(Math.max(1e-30, ll * rr));
}

describe('character over time (refinement ticket 05)', () => {
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(
      `${name}: no loop across the render, and its envelope holds throughout`,
      async () => {
        const { envelope } = acceptanceFor(preset);
        for (const seed of SEEDS) {
          const rendered = await render(preset, seed);
          assertNoRepetition(rendered, { minLagSeconds: 30 });
          // Each minute in turn stays inside the Mode's envelope.
          for (let from = FADE_IN_SECONDS + 2; from + 60 <= SECONDS; from += 60) {
            const bands = bandProfile(rendered, LISTENING_BANDS, { from, to: from + 60 });
            const label = `${name} seed ${seed} at ${Math.round(from)} s`;
            expect(bands.presence, label).toBeLessThan(envelope.maxPresenceShare);
            expect(bands.low, label).toBeLessThan(envelope.maxLowShare);
          }
        }
      },
      AUDIT ? 1_800_000 : 300_000,
    );
  }
});

describe('stereo and mono safety (refinement ticket 06)', () => {
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(
      `${name}: at maximum movement, wide but mono-safe, the sub-bass centred`,
      async () => {
        for (const seed of SEEDS) {
          const rendered = await render(preset, seed, 1);
          const span = { from: FADE_IN_SECONDS + 2 };
          const label = `${name} seed ${seed}`;
          expect(monoLossDb(rendered, span), `${label} mono loss`).toBeLessThan(MAX_MONO_LOSS_DB);
          expect(stereoImage(rendered, span).correlation, `${label} correlation`).toBeGreaterThan(
            MIN_CORRELATION,
          );
          if (bandShare(rendered, { toHz: 60 }, span) >= MIN_SUB_SHARE_TO_CHECK) {
            expect(await lowCorrelation(rendered, 60), `${label} sub correlation`).toBeGreaterThan(
              MIN_SUB_CORRELATION,
            );
          }
        }
      },
      AUDIT ? 1_800_000 : 300_000,
    );
  }
});
