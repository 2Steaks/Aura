/**
 * Pulse (ADR 0019), through the facade. Every Style, soloed and dry: healthy, click-free,
 * gentle at the top, every hit on its sixteenth grid, and no two bars sample-identical. Off in
 * every Preset unless asked for, and resting (no hits built) while muted. A tempo change is
 * heard within a beat without a stumble; a stop leaves nothing scheduled.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  assertSpectralBalance,
  integratedLoudness,
  MAX_HIGH_BAND_SHARE,
} from '../testing/audio-assertions.ts';
import { dry, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { realBeatBank } from '../testing/beat-bank.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  MODE_IDS,
  PRESETS,
  type Engine,
} from './index.ts';
import { BEAT_KITS } from './pulse/beat-bank.ts';
import { PULSE_STYLES, stepSeconds, type PulseStyle } from './layers/pulse.ts';

const SEED = 1;
const SECONDS = 16;
/** Onsets are found every 2 ms, over a window as long as one cycle at 45 Hz, the lowest voice. */
const ONSET_FRAME_SECONDS = 0.002;
const ONSET_WINDOW_SECONDS = 0.024;
/**
 * An onset may sit this far off its grid line: the window lets a loud hit cross the threshold
 * early and a quiet one late. Well under half the shortest step
 * (60 ms), so a hit off the grid still fails.
 */
const GRID_TOLERANCE_SECONDS = 0.02;
/** Two onsets closer than this are one hit: shorter than the shortest step (121 ms at 124 BPM). */
const ONSET_REFRACTORY_SECONDS = 0.09;
/** Peak of the soloed beat before the master trim: under the bed, with headroom. */
const MAX_PULSE_PEAK = 0.5;

function pulseOnly(engine: Engine, style: PulseStyle, tempo = 0.5): Engine {
  dry(solo(engine, 'pulse'), 'pulse');
  engine.setLayerLevel('pulse', 1);
  engine.setParameter('pulse.style', PULSE_STYLES.indexOf(style));
  engine.setParameter('pulse.tempo', tempo);
  return engine;
}

/** How the hits are made (ADR 0022): synthesised, or recorded in one of the two kits. */
interface Sound {
  readonly name: string;
  readonly kit: number;
  readonly recorded: boolean;
}
const SYNTHESISED: Sound = { name: 'synthesised', kit: 0, recorded: false };
/** Synthesised, then every kit in the bank: a kit added to the manifest is held to all of this. */
const SOUNDS: readonly Sound[] = [
  SYNTHESISED,
  ...BEAT_KITS.map((kit, index) => ({ name: `recorded, ${kit} kit`, kit: index, recorded: true })),
];

async function render(
  seconds: number,
  style: PulseStyle,
  during?: (engine: Engine, context: OfflineAudioContext) => void,
  sound: Sound = SYNTHESISED,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = pulseOnly(createEngine({ context, random: createRandomSource(SEED) }), style);
  engine.setParameter('pulse.kit', sound.kit);
  if (sound.recorded) engine.setBeatSamples(await realBeatBank());
  engine.start();
  during?.(engine, context);
  return context.startRendering();
}

/**
 * Onset times (seconds). The level is the RMS over a window one cycle of the lowest voice long
 * (so a low thump's own waveform doesn't ripple it), stepped every 2 ms. An onset is where it
 * rises well above the quietest of the previous 40 ms and above a floor relative to the
 * loudest, at most one per `ONSET_REFRACTORY_SECONDS`.
 */
function onsets(buffer: AudioBuffer, from: number): number[] {
  const hop = Math.round(ONSET_FRAME_SECONDS * buffer.sampleRate);
  const window = Math.round(ONSET_WINDOW_SECONDS * buffer.sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const energy = new Float64Array(buffer.length + 1);
  for (let i = 0; i < buffer.length; i++) {
    const mono = ((left[i] ?? 0) + (right[i] ?? 0)) / 2;
    energy[i + 1] = (energy[i] ?? 0) + mono * mono;
  }
  const rms: number[] = [];
  for (let start = 0; start + window <= buffer.length; start += hop) {
    rms.push(Math.sqrt(((energy[start + window] ?? 0) - (energy[start] ?? 0)) / window));
  }
  const floor = Math.max(...rms) * 0.05;
  const look = Math.round(0.04 / ONSET_FRAME_SECONDS);
  const found: number[] = [];
  for (let k = look; k < rms.length; k++) {
    const t = k * ONSET_FRAME_SECONDS;
    if (t < from) continue;
    const quietest = Math.min(...rms.slice(k - look, k));
    const value = rms[k] ?? 0;
    if (
      value > floor &&
      value > 4 * quietest &&
      t - (found.at(-1) ?? -1) > ONSET_REFRACTORY_SECONDS
    )
      found.push(t);
  }
  return found;
}

/** Largest distance of any onset from the sixteenth grid through the first one. */
function offGrid(times: readonly number[], step: number): number {
  const anchor = times[0] ?? 0;
  return Math.max(
    0,
    ...times.map((t) => {
      const steps = (t - anchor) / step;
      return Math.abs(steps - Math.round(steps)) * step;
    }),
  );
}

const CASES = PULSE_STYLES.flatMap((style) => SOUNDS.map((sound) => ({ style, sound })));

describe.each(CASES)('the $style Style, $sound.name, soloed and dry', ({ style, sound }) => {
  let rendered: AudioBuffer;
  const step = stepSeconds(style, 0.5);

  beforeAll(async () => {
    rendered = await render(SECONDS, style, undefined, sound);
    const kind = sound.recorded ? `-recorded-kit-${sound.kit}` : '';
    await saveRender(rendered, `pulse-${style}${kind}-seed-${SEED}-${SECONDS}s`);
  });

  it.runIf(sound.recorded)('is as loud recorded as synthesised, within 1 LU', async () => {
    const synthesised = await render(SECONDS, style);
    const span = { from: FADE_IN_SECONDS };
    const off = integratedLoudness(rendered, span) - integratedLoudness(synthesised, span);
    // A new kit is levelled from this: scale its sets' `gain` in beat-bank.json by the factor.
    expect(
      Math.abs(off),
      `${off.toFixed(2)} LU off: scale this kit's gains by ${(10 ** (-off / 20)).toFixed(3)}`,
    ).toBeLessThan(1);
  });

  it('is numerically clean, within its peak and free of clicks', () => {
    assertNumericallyClean(rendered);
    assertPeakBelow(rendered, MAX_PULSE_PEAK);
    assertNoClicks(rendered);
  });

  it('keeps its top end gentle', () => {
    assertSpectralBalance(
      rendered,
      { high: { max: MAX_HIGH_BAND_SHARE } },
      { from: FADE_IN_SECONDS, to: SECONDS },
    );
  });

  // Found by ear-like onset detection: right for short synthesised hits, but recorded ones ring
  // on into the next (an 808 kick for ~1.2 s), so they are checked where they are scheduled.
  it.runIf(!sound.recorded)(
    'puts every hit on its sixteenth grid, a beat at least every bar',
    () => {
      const times = onsets(rendered, FADE_IN_SECONDS);
      const beats = (SECONDS - FADE_IN_SECONDS) / (step * 4);
      expect(times.length).toBeGreaterThan(beats * 0.9);
      expect(offGrid(times, step)).toBeLessThan(GRID_TOLERANCE_SECONDS);
    },
  );

  it.runIf(sound.recorded)('schedules every recorded hit on its grid, from its onset', async () => {
    const Native = globalThis.AudioBufferSourceNode;
    const starts: { when: number; offset: number }[] = [];
    globalThis.AudioBufferSourceNode = class extends Native {
      override start(when = 0, offset = 0, duration?: number): void {
        starts.push({ when, offset });
        if (duration === undefined) super.start(when, offset);
        else super.start(when, offset, duration);
      }
    };
    try {
      await render(SECONDS, style, undefined, sound);
    } finally {
      globalThis.AudioBufferSourceNode = Native;
    }
    const hits = starts.filter(({ when }) => when > 0);
    const beats = (SECONDS - FADE_IN_SECONDS) / (step * 4);
    expect(hits.length).toBeGreaterThan(beats * 0.9);
    // Exactly on the grid (the scheduler's own arithmetic, so a microsecond is generous).
    expect(
      offGrid(
        hits.map(({ when }) => when),
        step,
      ),
    ).toBeLessThan(1e-6);
    // Each starts at its hit's onset, past any padding a decoder adds in front (none in
    // Chromium, which trims the encoder's: offset 0, the cut's own 2 ms pre-roll).
    for (const { offset } of hits) expect(offset).toBeGreaterThanOrEqual(0);
    for (const { offset } of hits) expect(offset).toBeLessThan(0.06);
  });

  it('never repeats a bar sample for sample', () => {
    const bar = Math.round(step * 16 * rendered.sampleRate);
    const first = Math.round(6 * rendered.sampleRate);
    const data = rendered.getChannelData(0);
    let difference = 0;
    for (let i = 0; i < bar; i++) {
      difference = Math.max(
        difference,
        Math.abs((data[first + i] ?? 0) - (data[first + bar + i] ?? 0)),
      );
    }
    expect(difference).toBeGreaterThan(1e-3);
  });
});

describe('the Pulse in the Presets', () => {
  it('plays the drum machine in Deep Focus and ADHD, and hand percussion elsewhere', () => {
    for (const preset of PRESETS) {
      const engine = createEngine({ context: offlineContext(1), presets: PRESETS });
      engine.setMode(preset.mode, preset.id);
      const kit = engine.getState().parameters['pulse.kit'];
      const machine = preset.mode === 'deep-focus' || preset.mode === 'adhd';
      expect(kit, preset.id).toBe(machine ? 1 : 0);
      engine.dispose();
    }
  });

  it('reports recorded hits once it has them', async () => {
    const engine = createEngine({ context: offlineContext(1) });
    expect(engine.getState().beatSamples).toBe('synthesised');
    engine.setBeatSamples(await realBeatBank());
    expect(engine.getState().beatSamples).toBe('recorded');
  });

  it('is off in every Mode, and kept out of the delay', () => {
    for (const mode of MODE_IDS) {
      const engine = createEngine({ context: offlineContext(1), random: createRandomSource(SEED) });
      engine.setMode(mode);
      const state = engine.getState();
      expect(state.layerLevels.pulse).toBe(0);
      expect(state.parameters['pulse.delay-send']).toBe(0);
      engine.dispose();
    }
  });

  it('builds hits once unmuted, and none after it is muted again', async () => {
    const context = offlineContext(20);
    const engine = createEngine({ context, random: createRandomSource(SEED) });
    dry(solo(engine, 'pulse'), 'pulse');
    engine.setLayerLevel('pulse', 0);
    engine.start();
    const counts: number[] = [];
    at(context, 4, () => counts.push(engine.getState().events.scheduled));
    at(context, 5, () => engine.setLayerLevel('pulse', 1));
    at(context, 8, () => counts.push(engine.getState().events.scheduled));
    at(context, 10, () => engine.setLayerLevel('pulse', 0));
    at(context, 16, () => counts.push(engine.getState().events.scheduled));
    await context.startRendering();
    expect(counts[0]).toBe(0);
    expect(counts[1]).toBeGreaterThan(0);
    expect(counts[2]).toBe(0);
  });
});

describe('changing tempo and Style while playing', () => {
  const CHANGE_AT = 8;
  let rendered: AudioBuffer;

  beforeAll(async () => {
    rendered = await render(16, 'heartbeat', (engine, context) => {
      at(context, CHANGE_AT, () => engine.setParameter('pulse.tempo', 1));
    });
  });

  it('is heard within a beat, on the new grid, without a stumble', () => {
    const slow = stepSeconds('heartbeat', 0.5);
    const fast = stepSeconds('heartbeat', 1);
    // Heard within a beat: everything from one old beat after the change is on the new grid.
    const after = onsets(rendered, CHANGE_AT + 4 * slow);
    expect(offGrid(after, fast)).toBeLessThan(GRID_TOLERANCE_SECONDS);
    const around = onsets(rendered, CHANGE_AT - 4 * slow).filter((t) => t < CHANGE_AT + 8 * slow);
    const gaps = around.slice(1).map((t, i) => t - (around[i] ?? 0));
    // No flam: no two hits closer than a sixteenth at the faster tempo.
    expect(Math.min(...gaps)).toBeGreaterThan(fast - GRID_TOLERANCE_SECONDS);
    assertNoClicks(rendered);
  });

  it('switches Style from the next step, still on the grid', async () => {
    const switched = await render(14, 'heartbeat', (engine, context) => {
      at(context, 7, () => engine.setParameter('pulse.style', PULSE_STYLES.indexOf('minimal')));
    });
    const step = stepSeconds('minimal', 0.5);
    expect(offGrid(onsets(switched, 7 + 1), step)).toBeLessThan(GRID_TOLERANCE_SECONDS);
    assertNoClicks(switched);
  });
});

describe('stopping', () => {
  it('leaves nothing scheduled and nothing sounding once silent', async () => {
    const context = offlineContext(16);
    const engine = pulseOnly(
      createEngine({ context, random: createRandomSource(SEED) }),
      'minimal',
    );
    engine.start();
    let events = { active: -1, scheduled: -1, nodes: -1 };
    at(context, 8, () => engine.stop(2));
    at(context, 14, () => (events = engine.getState().events));
    const rendered = await context.startRendering();
    expect(events).toEqual({ active: 0, scheduled: 0, nodes: 0 });
    assertPeakBelow(rendered, 1e-6, { from: 10.5, to: 16 });
  });
});
