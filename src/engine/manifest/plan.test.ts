/**
 * The decision port against the Python engine (ADR 0027): every plan the fixtures hold, exported by
 * aura-studio's own `plan` command, reproduced field for field. Only `rms_gain` is left out:
 * it needs the audio, and the player measures it (ticket 04). Regenerate the fixtures with
 * `tools/manifest-player/fixtures.sh`.
 */
import { describe, expect, it } from 'vitest';
import plansIndex from './fixtures/plans.json';
import {
  Automation,
  type CatalogueAsset,
  ENGINE_DECISIONS_VERSION,
  type Manifest,
  ManifestDecisions,
  plan,
  segmentRange,
} from './plan.ts';

const fixtures = import.meta.glob<{ default: unknown }>('./fixtures/*.json', { eager: true });

function fixture<T>(name: string): T {
  const loaded = fixtures[`./fixtures/${name}`];
  if (!loaded) throw new Error(`missing fixture ${name}`);
  return loaded.default as T;
}

function piece(name: string): { manifest: Manifest; catalogue: CatalogueAsset[] } {
  return {
    manifest: fixture<Manifest>(`${name}.manifest.json`),
    catalogue: fixture<{ assets: CatalogueAsset[] }>(`${name}.catalogue.json`).assets,
  };
}

/** The Python plan without what the port doesn't compute. */
function withoutRmsGain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutRmsGain);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).flatMap(([k, v]) => (k === 'rms_gain' ? [] : [[k, withoutRmsGain(v)]])),
    );
  }
  return value;
}

/**
 * Equal, field for field, floats to 1e-9 (relative): a few event values go through `pow`, `exp`
 * or `log1p`, whose last bit may differ between JavaScript and the C library. Names the first
 * difference by its path.
 */
function expectClose(actual: unknown, expected: unknown, path = '$'): void {
  if (typeof expected === 'number' && typeof actual === 'number') {
    const scale = Math.max(1, Math.abs(expected));
    if (Math.abs(actual - expected) > 1e-9 * scale) {
      expect.fail(`${path}: ${actual} is not ${expected}`);
    }
    return;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) {
      expect.fail(
        `${path}: ${JSON.stringify(actual)?.slice(0, 200)} is not ${JSON.stringify(expected).slice(0, 200)}`,
      );
    }
    expected.forEach((each, i) => expectClose((actual as unknown[])[i], each, `${path}[${i}]`));
    return;
  }
  if (expected && typeof expected === 'object') {
    if (!actual || typeof actual !== 'object') expect.fail(`${path}: missing`);
    const a = actual as Record<string, unknown>;
    const keys = new Set([...Object.keys(expected), ...Object.keys(a)]);
    for (const key of keys)
      expectClose(a[key], (expected as Record<string, unknown>)[key], `${path}.${key}`);
    return;
  }
  if (actual !== expected) expect.fail(`${path}: ${String(actual)} is not ${String(expected)}`);
}

interface PythonPlan {
  readonly engine_decisions_version: number;
  readonly seed: number;
  readonly window: { readonly from_s: number; readonly to_s: number };
}

describe('decision port', () => {
  it('implements the decisions version the fixtures were exported at', () => {
    expect(plansIndex.engine_decisions_version).toBe(ENGINE_DECISIONS_VERSION);
  });

  it.each(plansIndex.plans)('reproduces %s', (name) => {
    const python = fixture<PythonPlan>(name);
    expect(python.engine_decisions_version).toBe(ENGINE_DECISIONS_VERSION);
    const { manifest, catalogue } = piece(name.replace(/-\d+(-[a-z]+)?\.plan\.json$/, ''));
    const ported = plan(manifest, catalogue, python.window.from_s, python.window.to_s, {
      seed: python.seed,
    });
    expectClose(JSON.parse(JSON.stringify(ported)), withoutRmsGain(python));
  });

  it('resolves recordings in catalogue order, not the order the manifest pins them', () => {
    const { manifest, catalogue } = piece('rainfall');
    const d = new ManifestDecisions(manifest, catalogue);
    expect(manifest.layers[0]?.source.asset_ids).toEqual(['fs-554674', 'fs-849219']);
    expect(d.used.get('bed-rain-tent')?.[0]?.resolution.assets.map((a) => a.id)).toEqual([
      'fs-849219',
      'fs-554674',
    ]);
  });

  it('evaluates automation and drift as the Python engine does', () => {
    const { manifest, catalogue } = piece('woodland-endless');
    const d = new ManifestDecisions(manifest, catalogue);
    // the breezy spell: −26 → −22 dB over 240–300 s on an s-curve, and the cycle wraps at 900 s
    expect(d.gainDb('texture-canopy-wind', 240)).toBe(-26);
    expect(d.gainDb('texture-canopy-wind', 270)).toBeCloseTo(-24, 12);
    expect(d.gainDb('texture-canopy-wind', 400)).toBe(-22);
    expect(d.gainDb('texture-canopy-wind', 900 + 270)).toBe(d.gainDb('texture-canopy-wind', 270));
    // drift meets its points on the grid and stays between them
    const period = d.driftPeriod('bed-forest-air');
    expect(d.driftAt('bed-forest-air', 12 * period)).toBeCloseTo(
      d.driftPoint('bed-forest-air', 12),
      12,
    );
    const mid = d.driftAt('bed-forest-air', 12.5 * period);
    const [a, b] = [d.driftPoint('bed-forest-air', 12), d.driftPoint('bed-forest-air', 13)];
    expect(mid).toBeCloseTo((a + b) / 2, 12);
    // The scheduled gain is the automation plus drift; the player calls this same method.
    expect(d.layerGainDb('bed-forest-air', 12.5 * period)).toBeCloseTo(
      d.gainDb('bed-forest-air', 12.5 * period) + (1 / 2) * mid,
      12,
    );
    // Its optional cache holds only the two points the curve needs.
    const points = new Map<number, number>();
    expect(d.layerGainDb('bed-forest-air', 12.5 * period, points)).toBeCloseTo(
      d.layerGainDb('bed-forest-air', 12.5 * period),
      12,
    );
    expect(points.size).toBe(2);
  });

  it('lists the segments a window overlaps', () => {
    expect(segmentRange(0, 60)).toEqual([0]);
    expect(segmentRange(0, 60.5)).toEqual([0, 1]);
    expect(segmentRange(70, 120)).toEqual([1]);
    expect(segmentRange(69.9, 120)).toEqual([0, 1]);
  });

  it('ramps on the shapes the manifest names', () => {
    const a = new Automation(0);
    a.segments.push([10, 20, 0, 1, 'exponential']);
    expect(a.value(5)).toBe(0);
    expect(a.value(15)).toBeCloseTo((Math.exp(1.5) - 1) / (Math.exp(3) - 1), 15);
    expect(a.value(25)).toBe(1);
  });
});
