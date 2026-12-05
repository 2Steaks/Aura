/**
 * Event layers in the manifest player (manifest-player ticket 10), on `OfflineAudioContext` with a
 * small piece of its own: each event starts at the onset the decisions give, at its level (its
 * gain plus the layer's curve), panned equal-power to its azimuth; nothing sounds between them.
 */
import { describe, expect, it } from 'vitest';
import { createControlClock } from '../clock/control-clock.ts';
import { createRandomSource } from '../random/random-source.ts';
import { at } from '../../testing/render-harness.ts';
import { type CatalogueAsset, type Manifest, ManifestDecisions } from './plan.ts';
import { createManifestPlayer, type Piece } from './player.ts';

const RATE = 16_000;
const CALLS_S = 10;

const MANIFEST = {
  id: 'events-test',
  seed: 9,
  duration: { mode: 'endless', cycle_seconds: 120 },
  mix: { output: { sample_rate: RATE } },
  provenance: { revision: 1 },
  layers: [
    {
      id: 'calls',
      behaviour: 'intermittent',
      role: 'event',
      source: { type: 'recording', asset_ids: ['calls'] },
      level: { gain_db: { dist: 'uniform', min: -20, max: -14 } },
      spatial: { azimuth_deg: { dist: 'uniform', min: -60, max: 60 } },
      timing: {
        pattern: 'poisson',
        events_per_minute: 6,
        event_duration_s: { dist: 'uniform', min: 1, max: 2 },
        min_gap_s: 3,
      },
      variation: { pitch_semitones: { dist: 'uniform', min: -1, max: 1 }, no_repeat_within: 1 },
    },
  ],
  evolution: {
    phases: [
      { start_s: 0 },
      { start_s: 60, modulations: [{ layer: 'calls', parameter: 'gain_db', to: -12, ramp_s: 30 }] },
    ],
  },
} as unknown as Manifest;

const CATALOGUE: CatalogueAsset[] = [
  {
    id: 'calls',
    tags: [],
    licence: { type: 'CC0' },
    technical: { duration_s: CALLS_S, sample_rate: RATE },
    segments: [
      { start_s: 0, end_s: 2 },
      { start_s: 3, end_s: 5 },
      { start_s: 6, end_s: 8 },
    ],
    frames: CALLS_S * RATE,
  },
];

const PIECE: Piece = { id: MANIFEST.id, manifest: MANIFEST, catalogue: CATALOGUE };

function peak(data: Float32Array, from: number, to: number): number {
  let p = 0;
  for (let i = Math.max(0, from); i < Math.min(data.length, to); i += 1) {
    p = Math.max(p, Math.abs(data[i] as number));
  }
  return p;
}

describe('event layers', () => {
  it('play each event at its onset, level and pan, and nothing between', async () => {
    const seconds = 90;
    const c = new OfflineAudioContext({
      numberOfChannels: 2,
      length: seconds * RATE,
      sampleRate: RATE,
    });
    const p = createManifestPlayer(c, createRandomSource(4), createControlClock(c));
    p.output.connect(c.destination);
    p.setPiece(PIECE, 0);
    // steady tones, so a phrase's peak (1 after normalising) is its level
    const calls = c.createBuffer(2, CALLS_S * RATE, RATE);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = calls.getChannelData(ch);
      for (let i = 0; i < data.length; i += 1)
        data[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / RATE);
    }
    p.setBank(new Map([['calls', calls]]));
    p.start(30); // through the gain curve's ramp at 60–90 s
    let origin = 0;
    at(c, 1, () => {
      origin = (p.state().position as number) - c.currentTime;
    });
    const rendered = await c.startRendering();
    const [left, right] = [rendered.getChannelData(0), rendered.getChannelData(1)];
    const decisions = new ManifestDecisions(MANIFEST, CATALOGUE);
    const events = decisions.eventsBetween(30.2, 30 + seconds - 3).get('calls') ?? [];
    expect(events.length).toBeGreaterThan(5);
    const base = decisions.automation.get('calls')?.gain_db.base as number;
    let previousEnd = 0.2;
    for (const e of events) {
      const t = e.onset_s - origin;
      const n = Math.round(t * RATE);
      // silent before it, since the last one ended
      expect(peak(left, Math.round(previousEnd * RATE), n - 10)).toBeLessThan(1e-4);
      const level = 10 ** ((e.gain_db + decisions.gainDb('calls', e.onset_s) - base) / 20);
      const th = ((Math.sin((e.azimuth_deg * Math.PI) / 180) + 1) * Math.PI) / 4;
      const span = [n + 0.05 * RATE, n + 1 * RATE] as const;
      expect(20 * Math.log10(peak(left, ...span) / (level * Math.cos(th)))).toBeCloseTo(0, 0);
      expect(20 * Math.log10(peak(right, ...span) / (level * Math.sin(th)))).toBeCloseTo(0, 0);
      previousEnd = t + 2 / e.pitch_ratio + 0.01;
    }
  }, 60_000);
});
