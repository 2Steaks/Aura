/**
 * The manifest player on `OfflineAudioContext` (manifest-player ticket 04), with a small piece of
 * its own and synthetic recordings at 16 kHz (real recordings aren't committed, and long renders
 * at a low rate stay fast): joins don't click, a sequential take plays through its contiguous
 * joins sample for sample, levels follow the gain curve and drift the decisions give, and the
 * piece is silent until its recordings arrive.
 */
import { describe, expect, it } from 'vitest';
import { createControlClock } from '../clock/control-clock.ts';
import { createRandomSource } from '../random/random-source.ts';
import { assertNoClicks } from '../../testing/audio-assertions.ts';
import { at } from '../../testing/render-harness.ts';
import { encodeWav } from '../../testing/wav.ts';
import { type CatalogueAsset, ManifestDecisions, REF_RMS } from './plan.ts';
import { CHUNK_MARGIN_SECONDS, CHUNK_SECONDS, ENCODER_DELAY_FRAMES } from './package-contract.ts';
import {
  AUTOMATION_STEP_SECONDS,
  createManifestPlayer,
  type PieceBank,
  type ScheduledGain,
} from './player.ts';
import { MANIFEST, PIECE, RATE, SHORT_S, TAKE_S, noise, tone } from './test-piece.ts';

function context(seconds: number): OfflineAudioContext {
  return new OfflineAudioContext({ numberOfChannels: 2, length: seconds * RATE, sampleRate: RATE });
}

function player(c: OfflineAudioContext) {
  const p = createManifestPlayer(c, createRandomSource(11), createControlClock(c));
  p.output.connect(c.destination);
  p.setPiece(PIECE, 0);
  return p;
}

/** The piece time at context time `t`, read from the player's state at 1 s. */
function timeline(c: OfflineAudioContext, p: ReturnType<typeof player>) {
  let origin = NaN;
  at(c, 1, () => {
    origin = (p.state().position as number) - c.currentTime;
  });
  return (t: number) => origin + t;
}

function rmsOf(data: Float32Array, from: number, to: number): number {
  let sum = 0;
  for (let i = from; i < to; i += 1) sum += (data[i] as number) ** 2;
  return Math.sqrt(sum / (to - from));
}

describe('manifest player', () => {
  it('joins segments without clicks over ten minutes', async () => {
    const c = context(600);
    const p = player(c);
    p.setBank(
      new Map([
        ['take', tone(c, TAKE_S, 220)],
        ['a', tone(c, SHORT_S, 330)],
        ['b', tone(c, SHORT_S, 495)],
      ]) satisfies PieceBank,
    );
    p.start();
    const rendered = await c.startRendering();
    // segments joined throughout: about ten a layer
    expect(p.state().layers.every((l) => l.segments >= 10)).toBe(true);
    assertNoClicks(rendered, undefined, { from: 4 });
  }, 120_000);

  it('plays a sequential take straight through its contiguous joins', async () => {
    const c = context(260);
    const p = player(c);
    const take = tone(c, TAKE_S, 220);
    p.setBank(
      new Map([
        ['take', take],
        ['a', noise(c, SHORT_S, 1)],
        ['b', noise(c, SHORT_S, 2)],
      ]),
    );
    p.setLayer('texture', { muted: true }, 0);
    p.start();
    const pieceTime = timeline(c, p);
    const rendered = await c.startRendering();
    const source = take.getChannelData(0);
    const out = rendered.getChannelData(0);
    // one gain for the whole take: REF_RMS over its RMS, then the layer's −20 dB
    const gain = (REF_RMS / rmsOf(source, 0, source.length)) * 10 ** (-20 / 20);
    let checked = 0;
    let worst = 0;
    for (let n = 5 * RATE; n < out.length; n += 7) {
      const t = pieceTime(n / RATE);
      const i = Math.floor(t / 60);
      const into = t - 60 * i;
      // skip the wrap back to the start of the take (a real crossfade) and the run's fade-in
      if (i % 3 === 0 && into < 10) continue;
      const position = Math.round(((i % 3) * 60 + into) * RATE);
      worst = Math.max(worst, Math.abs((out[n] as number) - gain * (source[position] as number)));
      checked += 1;
    }
    expect(checked).toBeGreaterThan(400_000);
    expect(worst).toBeLessThan(1e-4);
  }, 60_000);

  it('follows the gain curve and drift the decisions give', async () => {
    const c = context(400);
    const p = player(c);
    p.setBank(
      new Map([
        ['take', tone(c, TAKE_S, 220)],
        ['a', noise(c, SHORT_S, 1)],
        ['b', noise(c, SHORT_S, 2)],
      ]),
    );
    p.setLayer('bed', { muted: true }, 0);
    p.start();
    const pieceTime = timeline(c, p);
    const rendered = await c.startRendering();
    const decisions = new ManifestDecisions(MANIFEST, PIECE.catalogue);
    const out = rendered.getChannelData(0);
    let worstDb = 0;
    for (let s = 5; s < 399; s += 1) {
      const t = pieceTime(s + 0.5);
      const expectedDb = decisions.layerGainDb('texture', t);
      const heard = 20 * Math.log10(rmsOf(out, s * RATE, (s + 1) * RATE) / REF_RMS);
      worstDb = Math.max(worstDb, Math.abs(heard - expectedDb));
    }
    expect(worstDb).toBeLessThan(0.5);
  }, 60_000);

  it('schedules the gain curve it is given, on the quarter-second grid', () => {
    const c = context(4);
    const scheduled: ScheduledGain[] = [];
    const p = createManifestPlayer(c, createRandomSource(11), createControlClock(c), {
      onScheduledGain: (event) => scheduled.push(event),
    });
    p.output.connect(c.destination);
    p.setPiece(PIECE, 0);
    p.start();
    const decisions = new ManifestDecisions(MANIFEST, PIECE.catalogue);
    const texture = scheduled.filter((each) => each.layerId === 'texture');
    expect(texture.length).toBeGreaterThan(1);
    for (const event of texture.slice(0, 10)) {
      expect(event.db).toBeCloseTo(decisions.layerGainDb('texture', event.pieceTime), 9);
    }
    expect(texture[1]?.pieceTime).toBeCloseTo(
      (texture[0]?.pieceTime ?? NaN) + AUTOMATION_STEP_SECONDS,
      6,
    );
  });

  it('is silent until its recordings arrive, then fades in', async () => {
    const c = context(16);
    const p = player(c);
    p.start();
    at(c, 6, () =>
      p.setBank(
        new Map([
          ['take', tone(c, TAKE_S, 220)],
          ['a', noise(c, SHORT_S, 1)],
          ['b', noise(c, SHORT_S, 2)],
        ]),
      ),
    );
    const rendered = await c.startRendering();
    const out = rendered.getChannelData(0);
    expect(rmsOf(out, 0, 6 * RATE)).toBe(0);
    expect(rmsOf(out, 9 * RATE, 16 * RATE)).toBeGreaterThan(0.005);
    assertNoClicks(rendered);
  });

  it('mutes a layer, and lets textures recede before the bed in a wind-down', async () => {
    const c = context(30);
    const p = player(c);
    p.setBank(
      new Map([
        ['take', noise(c, TAKE_S, 3)],
        ['a', noise(c, SHORT_S, 1)],
        ['b', noise(c, SHORT_S, 2)],
      ]),
    );
    p.setLayer('bed', { muted: true }, 0);
    p.start();
    at(c, 10, () => p.setWindDown(1));
    at(c, 20, () => p.setLayer('texture', { muted: true }));
    const rendered = await c.startRendering();
    const out = rendered.getChannelData(0);
    const before = rmsOf(out, 6 * RATE, 9 * RATE);
    const wound = rmsOf(out, 16 * RATE, 19 * RATE);
    // −12 dB for a texture at the wind-down's end, give or take its drift and gain curve
    expect(20 * Math.log10(wound / before)).toBeLessThan(-9);
    expect(rmsOf(out, 22 * RATE, 30 * RATE)).toBe(0);
    expect(p.state().layers.map((l) => [l.id, l.muted])).toEqual([
      ['bed', true],
      ['texture', true],
    ]);
  });

  it('carries on from where it stopped', async () => {
    const c = context(30);
    const p = player(c);
    p.setBank(
      new Map([
        ['take', noise(c, TAKE_S, 3)],
        ['a', noise(c, SHORT_S, 1)],
        ['b', noise(c, SHORT_S, 2)],
      ]),
    );
    p.start();
    let stoppedAt = 0;
    let resumedAt = 0;
    at(c, 8, () => {
      stoppedAt = p.state().position as number;
      p.stop(2);
    });
    at(c, 15, () => p.start());
    at(c, 16, () => {
      resumedAt = p.state().position as number;
    });
    await c.startRendering();
    // stopped 2 s later than read (the fade), resumed 0.1 s after start, read 1 s after start
    expect(resumedAt - stoppedAt).toBeCloseTo(2 + 0.9, 1);
  });

  it('plays chunked recordings through their joins, holding a few slices at most', async () => {
    const DELAY = ENCODER_DELAY_FRAMES;
    const CHUNK = CHUNK_SECONDS * RATE;
    const MARGIN = CHUNK_MARGIN_SECONDS * RATE;
    /** Chunks as the import cuts them, as WAV bytes (lossless), optionally after a delay. */
    const chunked = (c: BaseAudioContext, asset: string, whole: AudioBuffer, delayed: boolean) => {
      const bytes = new Map<string, ArrayBuffer>();
      const chunks = [];
      for (let core = 0; core < whole.length; core += CHUNK) {
        const coreEnd = Math.min(whole.length, core + CHUNK);
        const lo = Math.max(0, core - MARGIN);
        const hi = Math.min(whole.length, coreEnd + MARGIN);
        const pad = delayed ? DELAY : 0;
        const part = c.createBuffer(2, hi - lo + pad + (delayed ? 47 : 0), RATE);
        for (let ch = 0; ch < 2; ch += 1) {
          part.getChannelData(ch).set(whole.getChannelData(ch).subarray(lo, hi), pad);
        }
        const url = `${asset}-${core}.wav`;
        bytes.set(url, encodeWav(part).slice().buffer);
        chunks.push({
          url,
          start_frame: lo,
          end_frame: hi,
          core_start_frame: core,
          core_end_frame: coreEnd,
          bytes: 0,
          sha256: '',
        });
      }
      return {
        bytes,
        recording: {
          asset,
          start_frame: 0,
          end_frame: whole.length,
          chunks,
          ...(delayed ? { encoder_delay_frames: DELAY } : {}),
        },
      };
    };
    const play = async (delayed: boolean) => {
      const c = context(200);
      const take = tone(c, TAKE_S, 220);
      const parts = [
        chunked(c, 'take', take, delayed),
        chunked(c, 'a', noise(c, SHORT_S, 1), delayed),
        chunked(c, 'b', noise(c, SHORT_S, 2), delayed),
      ];
      const bytes = new Map(parts.flatMap((part) => [...part.bytes]));
      const p = createManifestPlayer(c, createRandomSource(11), createControlClock(c));
      p.output.connect(c.destination);
      // as the import does: a sequential take's RMS over both channels, for its one gain
      const both = [0, 1].map((ch) => rmsOf(take.getChannelData(ch), 0, take.length) ** 2);
      const takeRms = Math.sqrt(((both[0] as number) + (both[1] as number)) / 2);
      const recordings = parts.map((part) =>
        part.recording.asset === 'take' ? { ...part.recording, take_rms: takeRms } : part.recording,
      );
      p.setPiece({ ...PIECE, recordings }, 0);
      p.setFetch(async (url) => (bytes.get(url) as ArrayBuffer).slice(0));
      p.setLayer('texture', { muted: true }, 0);
      p.start(65); // inside segment 1, a contiguous stretch of the take
      const rendered = await c.startRendering();
      const source = take.getChannelData(0);
      const out = rendered.getChannelData(0);
      const gain = (REF_RMS / takeRms) * 10 ** (-20 / 20);
      let worst = 0;
      for (let n = 5 * RATE; n < out.length; n += 5) {
        const t = 65 + n / RATE - 0.1;
        const i = Math.floor(t / 60);
        const into = t - 60 * i;
        if (i % 3 === 0 && into < 10) continue; // the take's wrap: a real crossfade
        const position = Math.round(((i % 3) * 60 + into) * RATE);
        worst = Math.max(worst, Math.abs((out[n] as number) - gain * (source[position] as number)));
      }
      return { worst, state: p.state() };
    };
    const slice = 70 * RATE * 2 * 4;
    for (const delayed of [true, false]) {
      const { worst, state } = await play(delayed);
      // chunk joins (every 30 s) and segment joins (every 60 s) reproduce the take
      expect(worst).toBeLessThan(1e-4);
      // two layers, each holding its playing slice and at most the next one
      expect(state.peakDecodedBytes).toBeGreaterThan(0);
      expect(state.peakDecodedBytes).toBeLessThanOrEqual(4 * slice);
    }
  }, 120_000);

  it('plays a long take whose every catalogue region is shorter than a segment', () => {
    const c = context(1);
    const p = createManifestPlayer(c, createRandomSource(11), createControlClock(c));
    // The fire bed's shape: auto-detected (short) events on a long recording. The regions are
    // passed over and the whole take plays, as in the studio's `_recording_choice`.
    const catalogue = PIECE.catalogue.map((a) =>
      a.id === 'take'
        ? {
            ...a,
            segments: [
              { start_s: 10, end_s: 20 },
              { start_s: 40, end_s: 50 },
            ],
          }
        : a,
    );
    p.setPiece({ ...PIECE, catalogue }, 0);
    expect(p.state().layers.find((l) => l.id === 'bed')?.unsupported).toBeNull();
  });

  it('still refuses a take with neither a long region nor a long file', () => {
    const c = context(1);
    const p = createManifestPlayer(c, createRandomSource(11), createControlClock(c));
    const take = PIECE.catalogue.find((a) => a.id === 'take') as CatalogueAsset;
    const shortTake: CatalogueAsset = {
      ...take,
      technical: { ...take.technical, duration_s: 20 },
      frames: 20 * RATE,
      segments: [{ start_s: 5, end_s: 10 }],
    };
    const catalogue = PIECE.catalogue.map((a) => (a.id === 'take' ? shortTake : a));
    p.setPiece({ ...PIECE, catalogue }, 0);
    expect(p.state().layers.find((l) => l.id === 'bed')?.unsupported).toBe(
      'takes shorter than a segment (looped)',
    );
  });
});
