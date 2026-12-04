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
import { ManifestDecisions, REF_RMS } from './plan.ts';
import { createManifestPlayer, type PieceBank } from './player.ts';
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
    const period = decisions.driftPeriod('texture');
    const out = rendered.getChannelData(0);
    let worstDb = 0;
    for (let s = 5; s < 399; s += 1) {
      const t = pieceTime(s + 0.5);
      const expectedDb =
        decisions.gainDb('texture', t) + 1.5 * decisions.driftAt('texture', t, period);
      const heard = 20 * Math.log10(rmsOf(out, s * RATE, (s + 1) * RATE) / REF_RMS);
      worstDb = Math.max(worstDb, Math.abs(heard - expectedDb));
    }
    expect(worstDb).toBeLessThan(0.5);
  }, 60_000);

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

  it('skips the MP3 encoder delay when the decoder leaves it in, and only then', async () => {
    const DELAY = 1105;
    const files = (['take', 'a', 'b'] as const).map((asset) => ({
      asset,
      url: '',
      start_frame: 0,
      end_frame: (asset === 'take' ? TAKE_S : SHORT_S) * RATE,
      encoder_delay_frames: DELAY,
      bytes: 0,
      sha256: '',
    }));
    const worstError = async (delayed: boolean) => {
      const c = context(80);
      const p = createManifestPlayer(c, createRandomSource(11), createControlClock(c));
      p.output.connect(c.destination);
      p.setPiece({ ...PIECE, files }, 0);
      const take = tone(c, TAKE_S, 220);
      // as Chrome decodes an MP3: the encoder's delay first, then the recording, then padding
      const decoded = c.createBuffer(2, take.length + (delayed ? DELAY + 47 : 0), RATE);
      for (let ch = 0; ch < 2; ch += 1) {
        decoded.getChannelData(ch).set(take.getChannelData(ch), delayed ? DELAY : 0);
      }
      p.setBank(
        new Map([
          ['take', decoded],
          ['a', noise(c, SHORT_S, 1)],
          ['b', noise(c, SHORT_S, 2)],
        ]),
      );
      p.setLayer('texture', { muted: true }, 0);
      p.start(65); // inside segment 1, a contiguous stretch of the take
      const rendered = await c.startRendering();
      const source = take.getChannelData(0);
      const out = rendered.getChannelData(0);
      const gain = (REF_RMS / rmsOf(source, 0, source.length)) * 10 ** (-20 / 20);
      let worst = 0;
      for (let n = 5 * RATE; n < 50 * RATE; n += 5) {
        const position = Math.round((65 + n / RATE - 0.1) * RATE);
        worst = Math.max(worst, Math.abs((out[n] as number) - gain * (source[position] as number)));
      }
      return worst;
    };
    expect(await worstError(true)).toBeLessThan(1e-4);
    expect(await worstError(false)).toBeLessThan(1e-4);
  }, 60_000);
});
