import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  levelOverTime,
} from '../testing/audio-assertions.ts';
import { at, offlineContext, onQuantum, SAMPLE_RATE } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FADE_OUT_SECONDS,
  LAYER_IDS,
  PARAMETERS,
  OUTPUT_METER_FRAMES,
  type Engine,
} from './index.ts';
import { createEngineWithDrive } from './engine.ts';

/** -6 dBFS: the quiet harmonic pad must sit well below full scale. */
const PEAK_CEILING = 0.5;

/**
 * Every render uses a fixed Seed: the Seed chooses the pad's root and every drift rate, so an
 * unseeded test would judge a different sound on every run.
 */
const SEED = 1;

/**
 * Envelope tests judge the start/stop fades, not the sound. The tonal Layers' pairs keep a
 * shimmer even at movement 0 (ticket 13's beat-rate floor), so the still reference is the
 * noise Layer alone: no beating, and its own slow drifts stilled.
 */
function still(engine: Engine): Engine {
  for (const id of LAYER_IDS) engine.setLayerLevel(id, id === 'organic-noise' ? 1 : 0);
  for (const { id, name } of PARAMETERS) if (name === 'movement') engine.setParameter(id, 0);
  return engine;
}

/**
 * Level comparisons around a stop use RMS over this window rather than short-window peaks:
 * the pad's chord only repeats every 30–41 ms (its 9/4 partial puts the common period at a
 * quarter of the root), so a 10 ms peak depends on where in that cycle the window falls.
 * A 50 ms window still covers a varying 1.2–1.6 cycles, worth up to ~±7% in RMS.
 */
const AROUND_STOP_SECONDS = 0.05;

/** Checks every render must pass, whatever the scenario. */
function assertHealthy(rendered: AudioBuffer): void {
  assertNumericallyClean(rendered);
  assertPeakBelow(rendered, PEAK_CEILING);
  assertNoClicks(rendered);
}

describe('engine', () => {
  it('makes quiet, non-silent sound after start', async () => {
    const context = offlineContext(4);
    const engine = createEngine({ context, random: createRandomSource(SEED) });

    engine.start();
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-start');

    assertHealthy(rendered);
    // The fade-in passes -60 dBFS within its first few milliseconds.
    assertNoSilence(rendered, { from: 0.1 });
  });

  it('fades in on start instead of jumping to full level', async () => {
    const context = offlineContext(3);
    const engine = createEngine({ context, random: createRandomSource(SEED) });

    engine.start();
    const rendered = await context.startRendering();

    assertHealthy(rendered);
    const steady = assertPeakBelow(rendered, PEAK_CEILING, { from: 2, to: 3 });
    assertPeakBelow(rendered, steady * 0.1, { to: 0.01 });
    assertPeakBelow(rendered, steady * 0.5, { to: 0.05 });
  });

  it('rises smoothly to full level over the fade-in time', async () => {
    const context = offlineContext(FADE_IN_SECONDS + 1.5);
    const engine = still(createEngine({ context, random: createRandomSource(SEED) }));

    engine.start();
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-fade-in');

    assertHealthy(rendered);
    // Level climbs in every successive slice of the fade-in: no dips, steps or plateaus.
    const rising = levelOverTime(rendered, FADE_IN_SECONDS / 10, { to: FADE_IN_SECONDS });
    expect(rising).toHaveLength(10);
    rising.forEach(({ rms }, i) => {
      expect(rms).toBeGreaterThan((rising[i - 1]?.rms ?? 0) * 1.001 + 1e-6);
    });
    // And it has arrived: the second after the fade-in is at full, steady level.
    const steady = assertRmsWithin(
      rendered,
      {},
      { from: FADE_IN_SECONDS, to: FADE_IN_SECONDS + 1 },
    );
    assertRmsWithin(
      rendered,
      { min: steady * 0.97, max: steady * 1.03 },
      {
        from: FADE_IN_SECONDS + 1,
        to: FADE_IN_SECONDS + 1.5,
      },
    );
  });

  it('fades to true silence within the fade-out time on stop, without cutting off', async () => {
    const stopAt = onQuantum(4.03);
    const context = offlineContext(stopAt + FADE_OUT_SECONDS + 1);
    const engine = still(createEngine({ context, random: createRandomSource(SEED) }));

    engine.start();
    at(context, stopAt, () => engine.stop());
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-stop');

    assertHealthy(rendered);
    const beforeStop = assertRmsWithin(
      rendered,
      {},
      { from: stopAt - AROUND_STOP_SECONDS, to: stopAt },
    );
    const justAfterStop = assertRmsWithin(
      rendered,
      {},
      {
        from: stopAt,
        to: stopAt + AROUND_STOP_SECONDS,
      },
    );
    // The exponential fade loses ~6% over the first 50 ms and the window adds up to ~±7%;
    // a cut-off would lose everything.
    expect(justAfterStop).toBeGreaterThan(beforeStop * 0.85);
    // Halfway through, still audibly fading rather than already gone.
    assertNoSilence(rendered, { from: stopAt, to: stopAt + FADE_OUT_SECONDS / 2 });
    // Exactly zero once the fade-out time has passed.
    assertPeakBelow(rendered, Number.MIN_VALUE, { from: stopAt + FADE_OUT_SECONDS });
  });

  it('fades out cleanly when stopped part-way through the fade-in', async () => {
    const stopAt = onQuantum(1.27);
    const context = offlineContext(stopAt + FADE_OUT_SECONDS + 0.5);
    const engine = still(createEngine({ context, random: createRandomSource(SEED) }));

    engine.start();
    at(context, stopAt, () => engine.stop());
    const rendered = await context.startRendering();

    assertHealthy(rendered);
    const beforeStop = assertRmsWithin(
      rendered,
      {},
      { from: stopAt - AROUND_STOP_SECONDS, to: stopAt },
    );
    const justAfterStop = assertRmsWithin(
      rendered,
      {},
      {
        from: stopAt,
        to: stopAt + AROUND_STOP_SECONDS,
      },
    );
    // Turns from rising to falling at the level it had reached: no drop, no jump up (the
    // bounds allow for the window effect described at AROUND_STOP_SECONDS).
    expect(justAfterStop).toBeGreaterThan(beforeStop * 0.85);
    expect(justAfterStop).toBeLessThan(beforeStop * 1.15);
    assertPeakBelow(rendered, Number.MIN_VALUE, { from: stopAt + FADE_OUT_SECONDS });
  });

  it('restarts cleanly when started again during the fade-out', async () => {
    const context = offlineContext(6);
    const engine = createEngine({ context, random: createRandomSource(SEED) });

    engine.start();
    // Off-grid times so nothing happens to line up with a zero crossing and hide a click.
    at(context, 2.03, () => engine.stop());
    at(context, 2.57, () => engine.start());
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-restart-during-fade');

    assertHealthy(rendered);
    assertNoSilence(rendered, { from: 0.1 });
  });

  it('reverses the fade on a restart: back up from the level it had reached, never cut off', async () => {
    const stopAt = onQuantum(4.03);
    const restartAt = onQuantum(stopAt + 0.81);
    const context = offlineContext(restartAt + FADE_IN_SECONDS + 1);
    const engine = still(createEngine({ context, random: createRandomSource(SEED) }));

    engine.start();
    let chordBefore = -1;
    let chordAfter = -1;
    at(context, stopAt - AROUND_STOP_SECONDS, () => {
      chordBefore = engine.getState().harmony.chord.index;
    });
    at(context, stopAt, () => engine.stop());
    at(context, restartAt, () => engine.start());
    at(context, restartAt + FADE_IN_SECONDS + 0.5, () => {
      chordAfter = engine.getState().harmony.chord.index;
    });
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-restart-reverses-fade');

    assertHealthy(rendered);
    const steady = assertRmsWithin(rendered, {}, { from: stopAt - 0.5, to: stopAt });
    const beforeRestart = assertRmsWithin(
      rendered,
      {},
      { from: restartAt - AROUND_STOP_SECONDS, to: restartAt },
    );
    const afterRestart = assertRmsWithin(
      rendered,
      {},
      { from: restartAt, to: restartAt + AROUND_STOP_SECONDS },
    );
    // Part-way down when it turns around (the fade-out reaches about a fifth of full level by
    // then)...
    expect(beforeRestart).toBeLessThan(steady * 0.5);
    // ...and it turns at that level: no drop to silence, no jump (window effect as above).
    expect(afterRestart).toBeGreaterThan(beforeRestart * 0.85);
    expect(afterRestart).toBeLessThan(beforeRestart * 1.3);
    // The fade-out's stop was cancelled: still sounding long after it would have ended...
    assertNoSilence(rendered, { from: stopAt });
    // ...and back at the same steady level as before the stop.
    assertRmsWithin(
      rendered,
      { min: steady * 0.97, max: steady * 1.03 },
      { from: restartAt + FADE_IN_SECONDS, to: restartAt + FADE_IN_SECONDS + 0.5 },
    );
    // The same chord is sounding: the fade reversed, no new Bloom started.
    expect(chordAfter).toBe(chordBefore);
  });

  it('starts afresh, without overlap, when restarted in the last moments of a fade-out', async () => {
    const stopAt = onQuantum(2.03);
    // Too close to silence to reverse: the next Bloom waits for this one to finish.
    const restartAt = stopAt + FADE_OUT_SECONDS - 0.04;
    const context = offlineContext(restartAt + 3);
    const engine = createEngine({ context, random: createRandomSource(SEED) });

    engine.start();
    at(context, stopAt, () => engine.stop());
    at(context, restartAt, () => engine.start());
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-restart-at-end-of-fade');

    assertHealthy(rendered);
    assertNoSilence(rendered, { from: restartAt + 0.2 });
  });

  it('restarts repeatedly within one fade-out without clicks', async () => {
    const context = offlineContext(7);
    const engine = createEngine({ context, random: createRandomSource(SEED) });

    engine.start();
    at(context, 2.03, () => engine.stop());
    at(context, 2.31, () => engine.start());
    at(context, 2.67, () => engine.stop());
    at(context, 2.89, () => engine.start());
    const rendered = await context.startRendering();
    await saveRender(rendered, 'engine-rapid-restarts');

    assertHealthy(rendered);
    assertNoSilence(rendered, { from: 0.1 });
  });

  describe('dispose', () => {
    it('silences the engine quickly and click-free, then leaves it inert', async () => {
      const disposeAt = onQuantum(2.03);
      const context = offlineContext(4);
      const engine = createEngine({ context, random: createRandomSource(SEED) });

      engine.start();
      at(context, disposeAt, () => engine.dispose());
      // Every call after dispose is a safe no-op, including a second dispose.
      at(context, 2.5, () => {
        engine.dispose();
        engine.start();
        engine.stop();
        engine.start();
      });
      const rendered = await context.startRendering();
      await saveRender(rendered, 'engine-dispose');

      assertHealthy(rendered);
      // Within 100 ms the output is exactly zero, and it stays there despite the later start.
      assertPeakBelow(rendered, Number.MIN_VALUE, { from: disposeAt + 0.1 });
    });

    it('is safe on an engine that was never started', async () => {
      const context = offlineContext(1);
      const engine = createEngine({ context, random: createRandomSource(SEED) });

      engine.dispose();
      engine.dispose();
      engine.start();
      const rendered = await context.startRendering();

      assertPeakBelow(rendered, Number.MIN_VALUE);
    });
  });

  describe('master bus', () => {
    // -1 dBFS sample peak, from the architecture doc (section 5.1), not from the engine.
    const CEILING = 10 ** (-1 / 20);

    it('never lets the output peak exceed the ceiling with every input driven to maximum', async () => {
      const context = offlineContext(5);
      // +60 dB into the master bus: far beyond anything a layer at maximum can produce.
      const engine = createEngineWithDrive({ context, random: createRandomSource(SEED) }, 1000);

      engine.start();
      const rendered = await context.startRendering();
      await saveRender(rendered, 'engine-limiter-max-drive');

      assertNumericallyClean(rendered);
      // Measured in Chromium: about -1.3 dBFS (the soft-clip backstop's shoulder).
      assertPeakBelow(rendered, CEILING);
    });

    describe('sub-sonic high-pass', () => {
      /** Probe level: 0.1 peak (−20 dBFS), where Layers sit, well clear of the limiter. */
      const PROBE_LEVEL = 0.1;

      /**
       * Steady-state output RMS with the bus fed only `source` at PROBE_LEVEL (no Layer is
       * started), measured after two seconds, when the filter has long settled.
       */
      const throughBus = async (
        makeSource: (context: BaseAudioContext) => AudioScheduledSourceNode,
      ) => {
        const context = offlineContext(3);
        const source = makeSource(context);
        const probe = new GainNode(context, { gain: PROBE_LEVEL });
        source.connect(probe);
        source.start();
        createEngineWithDrive({ context, random: createRandomSource(SEED) }, 1, probe);
        return assertRmsWithin(await context.startRendering(), {}, { from: 2, to: 3 });
      };
      const sine = (frequency: number) => (context: BaseAudioContext) =>
        new OscillatorNode(context, { frequency });
      /**
       * Gain at `frequency` relative to 1 kHz through the same bus, so the bus's flat gain
       * (Chromium's compressor adds a constant ~0.86 dB of makeup gain) cancels out.
       */
      const relativeGain = async (frequency: number) =>
        (await throughBus(sine(frequency))) / (await throughBus(sine(1000)));

      it('passes the lowest musical content untouched', async () => {
        // The pad's lowest root: within 0.05 dB.
        expect(await relativeGain(98)).toBeGreaterThan(0.994);
        // E1, the lowest a drone root is expected to go: within 0.6 dB.
        expect(await relativeGain(41.2)).toBeGreaterThan(0.93);
      });

      it('removes inaudible rumble and DC before they reach the limiter', async () => {
        // 12 Hz rumble: down by at least 12 dB.
        expect(await relativeGain(12)).toBeLessThan(0.25);
        // A DC offset is removed entirely.
        const dc = (context: BaseAudioContext) => new ConstantSourceNode(context, { offset: 1 });
        expect(await throughBus(dc)).toBeLessThan(1e-4);
      });
    });

    it('leaves normal-level output untouched: the safety limiter is idle', async () => {
      // If neither the limiter nor the backstop is acting, halving the input exactly halves the output.
      const render = async (drive: number) => {
        const context = offlineContext(FADE_IN_SECONDS + 1);
        // Same seed for both, so the only difference between the renders is the drive.
        createEngineWithDrive({ context, random: createRandomSource(1) }, drive).start();
        return context.startRendering();
      };
      const steady = { from: FADE_IN_SECONDS, to: FADE_IN_SECONDS + 1 };
      const full = assertRmsWithin(await render(1), {}, steady);
      const half = assertRmsWithin(await render(0.5), {}, steady);
      expect(full / half).toBeCloseTo(2, 3);
    });
  });
});

describe('output meter', () => {
  const dbfs = (level: number) => 20 * Math.log10(level);
  const METER_WINDOW_SECONDS = OUTPUT_METER_FRAMES / SAMPLE_RATE;

  it('reports the output peak and RMS of the most recent audio, in dBFS', async () => {
    const readAt = onQuantum(FADE_IN_SECONDS + 0.5);
    const context = offlineContext(readAt + 0.5);
    const engine = createEngine({ context, random: createRandomSource(SEED) });
    let reading = engine.getOutputLevel();
    const beforeStart = reading;

    engine.start();
    at(context, readAt, () => {
      reading = engine.getOutputLevel();
    });
    const rendered = await context.startRendering();

    expect(beforeStart).toEqual({ peakDbfs: -Infinity, rmsDbfs: -Infinity });
    // The meter's window ends where the render had got to when it was read.
    const [actual] = levelOverTime(rendered, METER_WINDOW_SECONDS, {
      from: readAt - METER_WINDOW_SECONDS,
      to: readAt,
    });
    expect(actual).toBeDefined();
    expect(reading.peakDbfs).toBeCloseTo(dbfs(actual?.peak ?? 0), 1);
    expect(reading.rmsDbfs).toBeCloseTo(dbfs(actual?.rms ?? 0), 1);
    expect(reading.peakDbfs).toBeLessThan(-6);
  });

  it('reads silence after stop and after dispose', async () => {
    const context = offlineContext(5);
    const engine = createEngine({ context, random: createRandomSource(SEED) });
    const readings: number[] = [];

    engine.start();
    at(context, 1, () => engine.stop());
    at(context, 1 + FADE_OUT_SECONDS + 0.2, () => readings.push(engine.getOutputLevel().peakDbfs));
    at(context, 4, () => {
      engine.dispose();
      readings.push(engine.getOutputLevel().peakDbfs);
    });
    await context.startRendering();

    expect(readings).toEqual([-Infinity, -Infinity]);
  });
});
