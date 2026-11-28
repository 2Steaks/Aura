/**
 * The sleep timer and long stop fades through the facade (sound design ticket 11), on Sleep's
 * flagship Preset. The wind-down begins at its scheduled audio time; level and brightness fall
 * steadily; the output reaches exact silence at the end and the engine stops. Cancelling or
 * extending mid-wind-down recovers without a click. A long stop fade reaches silence exactly
 * when asked, and Sleep's own stop fades over 20 s.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  levelOverTime,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_OUT_SECONDS,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  type Engine,
  type EngineSnapshot,
} from './index.ts';

const SEED = 1;
/** A 150 s timer: its wind-down lasts the 120 s minimum, from 30 s to 150 s. */
const TIMER_SECONDS = 150;
const WIND_DOWN_FROM = 30;
const db = (linear: number) => 20 * Math.log10(Math.max(linear, 1e-12));

async function renderSleep(
  seconds: number,
  script: (engine: Engine, context: OfflineAudioContext) => void,
  sampleAt: readonly number[] = [],
): Promise<{ rendered: AudioBuffer; states: Map<number, EngineSnapshot> }> {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(SEED),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode('sleep');
  engine.start();
  script(engine, context);
  const states = new Map<number, EngineSnapshot>();
  for (const time of sampleAt) at(context, time, () => states.set(time, engine.getState()));
  return { rendered: await context.startRendering(), states };
}

/** RMS level in dB over each `windowSeconds` from `from` to `to`. */
const levels = (buffer: AudioBuffer, from: number, to: number, windowSeconds: number) =>
  levelOverTime(buffer, windowSeconds, { from, to }).map(({ rms }) => db(rms));

/** Largest absolute sample from `from` seconds to the end. */
function peakFrom(buffer: AudioBuffer, from: number): number {
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = Math.round(from * buffer.sampleRate); i < data.length; i++) {
      peak = Math.max(peak, Math.abs(data[i] ?? 0));
    }
  }
  return peak;
}

describe('the sleep timer', () => {
  it('winds down on schedule: quieter and darker together, then silence and stop', async () => {
    const end = TIMER_SECONDS;
    const { rendered, states } = await renderSleep(
      end + 10,
      (engine) => engine.setSleepTimer(TIMER_SECONDS),
      [WIND_DOWN_FROM - 2, WIND_DOWN_FROM + 60, end + 5],
    );
    await saveRender(rendered, `sleep-wind-down-seed-${SEED}-${TIMER_SECONDS}s`);
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);

    // Nothing before the scheduled start; halfway at its middle; stopped after the end.
    expect(states.get(WIND_DOWN_FROM - 2)?.windDown).toBe(0);
    expect(states.get(WIND_DOWN_FROM - 2)?.sleepTimer?.windDownFrom).toBeCloseTo(WIND_DOWN_FROM);
    expect(states.get(WIND_DOWN_FROM + 60)?.windDown).toBeCloseTo(0.5, 1);
    expect(states.get(end + 5)?.playing).toBe(false);
    expect(states.get(end + 5)?.sleepTimer).toBeNull();

    // Level falls steadily: every 10 s window quieter than the one before.
    const tenSecond = levels(rendered, WIND_DOWN_FROM + 5, end - 5, 10);
    for (let i = 1; i < tenSecond.length; i++) {
      expect(tenSecond[i] ?? 0).toBeLessThan(tenSecond[i - 1] ?? 0);
    }
    const before = levels(rendered, 10, WIND_DOWN_FROM, 20)[0] ?? 0;
    expect(before - (tenSecond.at(-1) ?? 0)).toBeGreaterThan(MIN_FALL_DB);

    // Darker as it goes: the top end closes with the level.
    const early = spectralCentroid(rendered, { from: 10, to: WIND_DOWN_FROM });
    const late = spectralCentroid(rendered, { from: end - 40, to: end - 20 });
    expect(late).toBeLessThan(early);

    // Exact silence once the stop's short fade is over.
    expect(peakFrom(rendered, end + FADE_OUT_SECONDS + 0.1)).toBe(0);
  });

  it('recovers smoothly from a cancel mid-wind-down, and keeps playing', async () => {
    const cancelAt = WIND_DOWN_FROM + 60;
    const { rendered, states } = await renderSleep(
      cancelAt + 60,
      (engine, context) => {
        engine.setSleepTimer(TIMER_SECONDS);
        at(context, cancelAt, () => engine.cancelSleepTimer());
      },
      [cancelAt + 55],
    );
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    expect(states.get(cancelAt + 55)?.playing).toBe(true);
    expect(states.get(cancelAt + 55)?.windDown).toBe(0);
    // Back near the level before the wind-down, and no 1 s step bigger than the material's own.
    const before = levels(rendered, 10, WIND_DOWN_FROM, 20)[0] ?? 0;
    // From halfway, recovery takes 40 s (0.75 dB a second).
    const after = levels(rendered, cancelAt + 45, cancelAt + 55, 10)[0] ?? 0;
    expect(Math.abs(after - before)).toBeLessThan(3);
    const own = levels(rendered, 5, WIND_DOWN_FROM, 1);
    const recovering = levels(rendered, cancelAt - 5, cancelAt + 40, 1);
    const largest = (series: number[]) =>
      Math.max(...series.slice(1).map((level, i) => Math.abs(level - (series[i] ?? level))));
    expect(largest(recovering)).toBeLessThan(largest(own) + 1);
  });

  it('extending mid-wind-down recovers smoothly and moves the end', async () => {
    const extendAt = WIND_DOWN_FROM + 60;
    // From halfway, recovery takes 40 s (0.75 dB a second).
    const { rendered, states } = await renderSleep(
      extendAt + 50,
      (engine, context) => {
        engine.setSleepTimer(TIMER_SECONDS);
        at(context, extendAt, () => engine.extendSleepTimer(600));
      },
      [extendAt + 45],
    );
    assertNoClicks(rendered);
    const state = states.get(extendAt + 45);
    expect(state?.playing).toBe(true);
    expect(state?.sleepTimer?.endsAt).toBeCloseTo(TIMER_SECONDS + 600);
    expect(state?.windDown).toBe(0);
  });
});

describe('long fades on stop', () => {
  it('a long stop fade reaches exact silence when asked, not before, with no click', async () => {
    const stopAt = 20;
    const fade = 30;
    const { rendered } = await renderSleep(stopAt + fade + 5, (engine, context) => {
      at(context, stopAt, () => engine.stop(fade));
    });
    assertNoClicks(rendered);
    // Still sounding near the end of the fade, silent after it.
    expect(peakFrom(rendered, stopAt + fade - 3)).toBeGreaterThan(0);
    expect(peakFrom(rendered, stopAt + fade + 0.05)).toBe(0);
    // Falling throughout.
    const fading = levels(rendered, stopAt + 1, stopAt + fade - 1, 4);
    for (let i = 1; i < fading.length; i++) {
      expect(fading[i] ?? 0).toBeLessThan(fading[i - 1] ?? 0);
    }
  });

  it('Sleep stops over its own 20 s fade when no duration is given', async () => {
    const stopAt = 15;
    const { rendered } = await renderSleep(stopAt + 25, (engine, context) => {
      at(context, stopAt, () => engine.stop());
    });
    assertNoClicks(rendered);
    expect(peakFrom(rendered, stopAt + 17)).toBeGreaterThan(0);
    expect(peakFrom(rendered, stopAt + 20.05)).toBe(0);
  });
});

/** The wind-down must take the level down by at least this much before its end (dB). */
const MIN_FALL_DB = 30;
