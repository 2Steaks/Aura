/**
 * A Nature source that plays a recording (ADR 0029, recorded-nature ticket 01): the bus hosts the
 * manifest player's test piece as rain, at 16 kHz. It sounds where the marker gives it weight,
 * is released after the hold, is silent until its recordings arrive, and a drag across it is
 * click-free. The piece's own joins are the player's tests.
 */
import { describe, expect, it } from 'vitest';
import { createControlClock } from '../clock/control-clock.ts';
import { createRandomSource } from '../random/random-source.ts';
import { assertNoClicks } from '../../testing/audio-assertions.ts';
import { at } from '../../testing/render-harness.ts';
import { PIECE, RATE, testBank } from '../manifest/test-piece.ts';
import { importedPieces } from '../manifest/pieces.ts';
import { AVAILABLE_NATURE_SOURCES } from './grid.ts';
import { createNatureBus } from './nature-bus.ts';
import { naturePieceId, natureRecordings } from './recordings.ts';
import { SYNTHESISED_NATURE_SOURCES } from './sources.ts';

const RAIN = { x: 1, y: 0.5, level: 1 };
const WAVES = { x: 1, y: 1, level: 1 };

function setup(seconds: number) {
  const c = new OfflineAudioContext({
    numberOfChannels: 2,
    length: seconds * RATE,
    sampleRate: RATE,
  });
  const bus = createNatureBus(c, createRandomSource(5), createControlClock(c), false, {
    rain: PIECE,
  });
  bus.output.connect(c.destination);
  return { c, bus };
}

function rmsBetween(buffer: AudioBuffer, from: number, to: number): number {
  const data = buffer.getChannelData(0);
  let sum = 0;
  const a = Math.floor(from * RATE);
  const b = Math.floor(to * RATE);
  for (let i = a; i < b; i += 1) sum += (data[i] as number) ** 2;
  return Math.sqrt(sum / (b - a));
}

describe('a recorded Nature source', () => {
  it('plays its recording where the marker gives it weight, in place of its synthesis', async () => {
    const { c, bus } = setup(30);
    bus.setBank(testBank(c, 'noise'));
    bus.set(RAIN, true);
    bus.start();
    const rendered = await c.startRendering();
    expect(bus.state().recorded).toEqual(['rain']);
    expect(bus.state().sounding).toEqual(['rain']);
    expect(rmsBetween(rendered, 10, 30)).toBeGreaterThan(1e-3);
  }, 60_000);

  it('is silent until its recordings arrive', async () => {
    const { c, bus } = setup(15);
    bus.set(RAIN, true);
    bus.start();
    const rendered = await c.startRendering();
    expect(rmsBetween(rendered, 0, 15)).toBe(0);
  }, 60_000);

  it('is released after the marker leaves it, and fades to silence', async () => {
    const { c, bus } = setup(40);
    bus.setBank(testBank(c, 'noise'));
    bus.set({ ...RAIN, level: 1 }, true);
    bus.start();
    // Off rain, at level 0: nothing else is heard while rain is held and released.
    at(c, 10, () => bus.set({ ...WAVES, level: 0 }, false));
    const rendered = await c.startRendering();
    expect(rmsBetween(rendered, 5, 10)).toBeGreaterThan(1e-3);
    expect(rmsBetween(rendered, 30, 40)).toBe(0);
    expect(bus.state().sounding).toEqual([]);
  }, 60_000);

  it('follows a drag onto and off it without a click', async () => {
    const { c, bus } = setup(40);
    bus.setBank(testBank(c, 'tone'));
    bus.set({ x: 0.5, y: 0.5, level: 1 }, true);
    bus.start();
    for (let step = 1; step <= 40; step += 1) {
      const p = step / 40;
      // Wind (smooth noise; the fire's pops would read as clicks) across to rain and back.
      at(c, 8 + p * 16, () => bus.set({ x: p < 0.5 ? 0.5 + p : 1.5 - p, y: 0.5, level: 1 }, false));
    }
    const rendered = await c.startRendering();
    assertNoClicks(rendered, undefined, { from: 4 });
  }, 120_000);
});

describe('which sources are recorded', () => {
  it('is the imported pieces named nature-<source>', () => {
    const pieces = new Map([
      ['nature-rain', PIECE],
      ['rain-on-tent-pine-forest', PIECE],
    ]);
    expect(Object.keys(natureRecordings(pieces))).toEqual(['rain']);
    expect(natureRecordings(pieces).rain?.manifest).toBe(PIECE.manifest);
  });
});

describe('what production plays', () => {
  it('every source on the grid is synthesised or has a signed-off recording, never silent', () => {
    // Drafts never ship (`importedPieces`), so a draft alone would leave the cell silent.
    const shipped = importedPieces(undefined, false);
    for (const id of AVAILABLE_NATURE_SOURCES) {
      expect(
        SYNTHESISED_NATURE_SOURCES.has(id) || shipped.has(naturePieceId(id)),
        `${id}: no synthesis and no approved nature-${id} piece`,
      ).toBe(true);
    }
  });
});
