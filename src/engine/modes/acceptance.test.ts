/**
 * Every Mode within its acceptance profile across the controls' range (QA, handoff 7, ticket
 * 03), for every Preset (each flagship and the further Soundscapes): defaults, the extreme corners of the six macros (volume at full: it only ever lowers
 * the level), and a seeded random sample. The fast run takes defaults and the all-low and
 * all-high corners; `npm run audit` takes all 64 corners and the random sample.
 */
import { describe, expect, inject, it } from 'vitest';
import {
  bandProfile,
  bandShare,
  LISTENING_BANDS,
  assertNoClicks,
  assertNumericallyClean,
  integratedLoudness,
  truePeak,
} from '../../testing/audio-assertions.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import { withRecorded } from '../../testing/recorded.ts';
import {
  createEngine,
  createRandomSource,
  MACRO_IDS,
  MODE_DEFINITIONS,
  PRESETS,
  PREFERENCE_DIMENSIONS,
  type MacroValues,
  type ModePreset,
} from '../index.ts';
import { acceptanceFor, playsRecordedNature } from './acceptance.ts';

const AUDIT = inject('audit');
const SECONDS = 30;
/** After the fade-in and the macros' glide. */
const SPAN = { from: 8 };
const dbfs = (linear: number) => 20 * Math.log10(linear);

type Point = Partial<MacroValues>;

function corners(): Point[] {
  const all: Point[] = [];
  for (let mask = 0; mask < 2 ** MACRO_IDS.length; mask++) {
    all.push(Object.fromEntries(MACRO_IDS.map((id, i) => [id, (mask >> i) & 1])));
  }
  return all;
}

function randomPoints(count: number, seed: number): Point[] {
  const random = createRandomSource(seed);
  return Array.from({ length: count }, () =>
    Object.fromEntries(MACRO_IDS.map((id) => [id, random.next()])),
  );
}

const low = Object.fromEntries(MACRO_IDS.map((id) => [id, 0])) as Point;
const high = Object.fromEntries(MACRO_IDS.map((id) => [id, 1])) as Point;

/** Flagships keep their Mode's name in test titles; further Presets show their id. */
const nameOf = (preset: ModePreset) => (preset.id.endsWith('.flagship') ? preset.mode : preset.id);

async function render(
  preset: ModePreset,
  macros: Point,
  seed = 1,
  bias?: Parameters<ReturnType<typeof createEngine>['setPreferenceBias']>[0],
) {
  const context = offlineContext(SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(preset.mode, preset.id);
  await withRecorded(engine, context, preset);
  for (const [id, value] of Object.entries(macros)) engine.setMacro(id as keyof MacroValues, value);
  if (bias) engine.setPreferenceBias(bias);
  engine.start();
  const limiter: number[] = [];
  for (let t = SPAN.from; t < SECONDS; t += 0.25) {
    at(context, t, () => limiter.push(engine.getState().observed.limiterReductionDb));
  }
  const rendered = await context.startRendering();
  assertNumericallyClean(rendered);
  return { rendered, limiter };
}

function check(
  preset: ModePreset,
  name: string,
  label: string,
  rendered: AudioBuffer,
  limiter: number[],
  defaults: boolean,
) {
  const profile = acceptanceFor(preset);
  const peak = dbfs(truePeak(rendered, SPAN));
  expect(peak, `${name} ${label} true peak`).toBeLessThan(
    defaults ? profile.defaultTruePeakDbfs : profile.maxTruePeakDbfs,
  );
  expect(bandShare(rendered, { toHz: 60 }, SPAN), `${name} ${label} sub`).toBeLessThan(
    profile.maxSubShare,
  );
  expect(bandShare(rendered, { toHz: 25 }, SPAN), `${name} ${label} infrasonic`).toBeLessThan(
    profile.maxInfrasonicShare,
  );
  expect(bandShare(rendered, { fromHz: 4000 }, SPAN), `${name} ${label} high`).toBeLessThan(
    profile.maxHighShare,
  );
  const engaged = limiter.filter((reduction) => reduction > 0.5).length / limiter.length;
  expect(engaged, `${name} ${label} limiter`).toBeLessThanOrEqual(
    defaults ? 0 : profile.maxLimiterEngagement,
  );
}

/**
 * A soundscape-skills piece's recordings (ADR 0027), and Nature played from recordings (ADR 0029),
 * are full of transients the click detector takes for clicks (a raindrop by the mic rises over ten
 * samples to 20 dB over the rain); their joins are held click-free in
 * src/engine/manifest/player.test.ts and src/engine/nature/recorded-source.test.ts.
 */
const recordedTransients = (preset: ModePreset) =>
  preset.piece !== undefined || playsRecordedNature(preset);

describe('spectral envelope (refinement ticket 04)', () => {
  const seeds = AUDIT ? [1, 2, 3] : [1];
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(
      `${name}: presence, sub against low-mid, and low within its envelope at min and max intensity`,
      async () => {
        const { envelope } = acceptanceFor(preset);
        for (const seed of seeds) {
          for (const intensity of [0, 1]) {
            const { rendered } = await render(preset, { intensity }, seed);
            const bands = bandProfile(rendered, LISTENING_BANDS, SPAN);
            const label = `${name} seed ${seed} intensity ${intensity}`;
            expect(bands.presence, `${label} presence`).toBeLessThan(envelope.maxPresenceShare);
            expect(
              (bands.sub ?? 0) / Math.max(1e-9, bands.lowMid ?? 0),
              `${label} sub/low-mid`,
            ).toBeLessThan(envelope.maxSubToLowMid);
            expect(bands.low, `${label} low`).toBeLessThan(envelope.maxLowShare);
          }
        }
      },
      AUDIT ? 600_000 : 120_000,
    );
  }
});

/**
 * How far a full personal lean may move a Mode's loudness from its target (LU): the designed
 * reach of the intensity preference (preference.test.ts measured −2.6 to +1.7 LU at the caps),
 * with margin. Personalisation shapes the sound inside the Mode, never outside it.
 */
const PERSONAL_LOUDNESS_REACH_LU = { less: 3.5, more: 2.5 };

describe('personalisation stays in character (refinement ticket 08)', () => {
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(`${name}: at the most extreme personal profiles, within its envelope and loudness reach`, async () => {
      for (const lean of [-1, 1]) {
        const full = Object.fromEntries(
          PREFERENCE_DIMENSIONS.map((each) => [each, lean]),
        ) as Record<(typeof PREFERENCE_DIMENSIONS)[number], number>;
        const narrowing = Object.fromEntries(
          PREFERENCE_DIMENSIONS.map((each) => [each, 1]),
        ) as typeof full;
        const { rendered, limiter } = await render(preset, {}, 1, { lean: full, narrowing });
        const label = `${name} lean ${lean}`;
        check(preset, name, label, rendered, limiter, false);
        const bands = bandProfile(rendered, LISTENING_BANDS, SPAN);
        const { envelope, loudnessLufs } = acceptanceFor(preset);
        expect(bands.presence, `${label} presence`).toBeLessThan(envelope.maxPresenceShare);
        expect(bands.low, `${label} low`).toBeLessThan(envelope.maxLowShare);
        const loudness = integratedLoudness(rendered, SPAN);
        expect(loudness, `${label} loudness`).toBeGreaterThan(
          loudnessLufs.min - PERSONAL_LOUDNESS_REACH_LU.less,
        );
        expect(loudness, `${label} loudness`).toBeLessThan(
          loudnessLufs.max + PERSONAL_LOUDNESS_REACH_LU.more,
        );
        if (!recordedTransients(preset)) assertNoClicks(rendered, undefined, SPAN);
      }
    }, 300_000);
  }
});

describe.skipIf(!AUDIT)('loudness across Seeds (refinement ticket 03)', () => {
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(`${name}: at its defaults, on its loudness target at Seeds 2 and 3`, async () => {
      for (const seed of [2, 3]) {
        const { rendered, limiter } = await render(preset, {}, seed);
        const loudness = integratedLoudness(rendered, SPAN);
        const { min, max } = acceptanceFor(preset).loudnessLufs;
        expect(loudness, `${name} seed ${seed}`).toBeGreaterThan(min);
        expect(loudness, `${name} seed ${seed}`).toBeLessThan(max);
        expect(limiter.every((reduction) => reduction <= 0.5)).toBe(true);
      }
    }, 300_000);
  }
});

describe('acceptance profiles', () => {
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(`${name}: at its defaults, within loudness, true peak, bands; limiter idle`, async () => {
      const { rendered, limiter } = await render(preset, {});
      check(preset, name, 'defaults', rendered, limiter, true);
      const loudness = integratedLoudness(rendered, SPAN);
      const { min, max } = acceptanceFor(preset).loudnessLufs;
      expect(loudness).toBeGreaterThan(min);
      expect(loudness).toBeLessThan(max);
      if (!recordedTransients(preset)) assertNoClicks(rendered, undefined, SPAN);
    }, 120_000);

    const points: [string, Point][] = AUDIT
      ? [
          ...corners().map((point, i): [string, Point] => [`corner ${i}`, point]),
          ...randomPoints(8, PRESETS.indexOf(preset) + 11).map((point, i): [string, Point] => [
            `random ${i}`,
            point,
          ]),
        ]
      : [
          ['all low', low],
          ['all high', high],
        ];
    it(
      `${name}: across the controls (${points.length} points), within its profile`,
      async () => {
        for (const [label, point] of points) {
          const { rendered, limiter } = await render(preset, point);
          check(preset, name, label, rendered, limiter, false);
        }
      },
      AUDIT ? 3_600_000 : 300_000,
    );
  }
});

describe('a Soundscape with a piece', () => {
  it('keeps its Mode’s profile, with nature’s high and presence ceilings', () => {
    const piece = { id: 'p', manifest: {} as never, catalogue: [] };
    const own = acceptanceFor({ mode: 'sleep' });
    const withPiece = acceptanceFor({ mode: 'sleep', piece });
    expect(withPiece).toEqual({
      ...own,
      maxHighShare: 0.15,
      envelope: { ...own.envelope, maxPresenceShare: 0.25 },
    });
  });
});
