/**
 * The soundscape-skills engine's event timeline, ported (ADR 0027, manifest-player ticket 10):
 * `soundscape/render/timeline.py`'s `compile_timeline` (onsets by pattern, each event's variation,
 * triggers, then the constraints) for intermittent layers, with the numpy behaviour it depends
 * on reproduced: pairwise `sum`, sequential `cumsum`, `searchsorted`, Python's half-even
 * `round`. Held to the plans the Python engine exports (`plan.test.ts`).
 *
 * Every decision here comes from `rngFor` streams, as in Python; a few values go through `exp`,
 * `log1p` or `pow`, whose last bit may differ between JavaScript and the C library, so the test
 * compares floats to 1e-9.
 */
import { type NumpyGenerator, rngFor } from './numpy-random.ts';
import type {
  Automation,
  AutomatedParameter,
  Distribution,
  Manifest,
  ManifestLayer,
} from './plan.ts';

/** `DEFAULT_JITTER`: jittered-periodic intervals vary ±30%. */
const DEFAULT_JITTER = 0.3;
/** `RATE_BLOCK_S`: events_per_minute is redrawn every block. */
const RATE_BLOCK_S = 60;
/** `MAX_DEFER_S`: avoid_overlap_with gives up after deferring this long. */
const MAX_DEFER_S = 15;
/** `COUNT_SPREAD`: the event count's spread, as a share of Poisson's. */
const COUNT_SPREAD = 0.35;
/** The Poisson rate curve's grid, seconds. */
const POISSON_STEP = 0.25;

/** `Event`: one event of an intermittent layer, its onset relative to its cycle (or absolute). */
export interface PieceEvent {
  layer: string;
  onset_s: number;
  duration_s: number;
  gain_db: number;
  azimuth_deg: number;
  elevation_deg: number;
  distance_m: number;
  pitch_ratio: number;
  stretch: number;
  lowpass_hz: number | null;
  variant: number;
  seed: number;
  speed_deg_per_s: number;
  triggered_by: string | null;
}

/** An intermittent layer's manifest fields the timeline reads. */
export interface EventLayer extends ManifestLayer {
  readonly timing: {
    readonly pattern: 'poisson' | 'jittered-periodic' | 'clustered';
    readonly events_per_minute: Distribution;
    readonly event_duration_s?: Distribution;
    readonly min_gap_s?: number;
    readonly cluster?: { readonly size: Distribution; readonly gap_s: Distribution };
  };
  readonly variation?: {
    readonly min_variants?: number;
    readonly no_repeat_within?: number;
    readonly gain_jitter_db?: Distribution;
    readonly pitch_semitones?: Distribution;
    readonly time_stretch?: Distribution;
    readonly lowpass_hz?: Distribution;
  };
  readonly triggers?: readonly {
    readonly layer: string;
    readonly probability: number;
    readonly delay_s: Distribution;
    readonly count?: Distribution;
  }[];
  readonly constraints?: {
    readonly max_simultaneous?: number;
    readonly avoid_overlap_with?: readonly string[];
  };
}

/** Python's `round(x)`: to the nearest integer, ties to even. */
export function roundHalfEven(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}

/**
 * Python's `round(x, digits)`: the exact binary value rounded half-even at `digits` decimals
 * (from its exact decimal expansion, which `toFixed` gives for the magnitudes used here).
 */
export function roundTo(x: number, digits: number): number {
  if (!Number.isFinite(x)) return x;
  const exact = Math.abs(x).toFixed(60);
  const [whole = '0', fraction = ''] = exact.split('.');
  const kept = fraction.slice(0, digits);
  const rest = fraction.slice(digits);
  let unit = BigInt(whole + kept);
  const half = rest[0] ?? '0';
  const beyond = /[1-9]/.test(rest.slice(1));
  if (half > '5' || (half === '5' && (beyond || unit % 2n === 1n))) unit += 1n;
  const text = unit.toString().padStart(digits + 1, '0');
  const value = Number(`${text.slice(0, -digits || undefined)}.${text.slice(-digits)}`);
  return x < 0 ? -value : value;
}

/** numpy's pairwise summation (`pairwise_sum_DOUBLE`), as `ndarray.sum` adds a float64 array. */
export function pairwiseSum(values: ArrayLike<number>, from = 0, n = values.length): number {
  if (n < 8) {
    let res = 0;
    for (let i = 0; i < n; i += 1) res += values[from + i] as number;
    return res;
  }
  if (n <= 128) {
    const r = Array.from({ length: 8 }, (_, j) => values[from + j] as number);
    let i = 8;
    for (; i < n - (n % 8); i += 8) {
      for (let j = 0; j < 8; j += 1) r[j] = (r[j] as number) + (values[from + i + j] as number);
    }
    const [r0, r1, r2, r3, r4, r5, r6, r7] = r as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    let res = r0 + r1 + (r2 + r3) + (r4 + r5 + (r6 + r7));
    for (; i < n; i += 1) res += values[from + i] as number;
    return res;
  }
  let n2 = Math.floor(n / 2);
  n2 -= n2 % 8;
  return pairwiseSum(values, from, n2) + pairwiseSum(values, from + n2, n - n2);
}

/** `sample(d, rng)`, with numpy's `normal` and the rejection-sampled `truncnorm`. */
export function sample(d: Distribution, rng: NumpyGenerator): number {
  if (typeof d === 'number') return d;
  switch (d.dist) {
    case 'const':
      return d.value;
    case 'choose':
      return rng.choice(d.choices);
    case 'uniform':
      return rng.uniform(d.min, d.max);
    case 'normal':
      return rng.normal(d.mean, d.std);
    case 'truncnorm': {
      const { mean, std } = d;
      const { min, max } = d as typeof d & { readonly min: number; readonly max: number };
      if (std === 0) return Math.min(Math.max(mean, min), max);
      for (let i = 0; i < 100; i += 1) {
        const x = rng.normal(mean, std);
        if (min <= x && x <= max) return x;
      }
      return Math.min(Math.max(mean, min), max);
    }
  }
}

/** `mean(d)`. */
export function mean(d: Distribution): number {
  if (typeof d === 'number') return d;
  switch (d.dist) {
    case 'const':
      return d.value;
    case 'choose':
      return pairwiseSum(d.choices) / d.choices.length;
    case 'uniform':
      return (d.min + d.max) / 2;
    default:
      return d.mean;
  }
}

/** `_rate_blocks`. */
function rateBlocks(timing: EventLayer['timing'], duration: number, rng: NumpyGenerator): number[] {
  const n = Math.max(1, Math.ceil(duration / RATE_BLOCK_S));
  return Array.from({ length: n }, () => Math.max(0, sample(timing.events_per_minute, rng)));
}

/** `_lam`: the rate at `t`, events per second. */
function lam(t: number, blocks: readonly number[], scale: Automation): number {
  const b = blocks[Math.min(Math.floor(t / RATE_BLOCK_S), blocks.length - 1)] as number;
  return Math.max(0, b * scale.value(t)) / 60;
}

/** `_poisson`: reduced-variance Poisson onsets (ADR-009 there). */
function poisson(
  duration: number,
  blocks: readonly number[],
  scale: Automation,
  rng: NumpyGenerator,
  rateDiv = 1,
  minGap = 0,
): number[] {
  const count = Math.ceil(duration / POISSON_STEP);
  const grid = Array.from({ length: count }, (_, k) => k * POISSON_STEP);
  const rates = Float64Array.from(grid, (t) => lam(t, blocks, scale) / rateDiv);
  const expected = pairwiseSum(rates) * POISSON_STEP;
  if (expected <= 0) return [];
  const n = Math.max(0, roundHalfEven(rng.normal(expected, Math.sqrt(expected) * COUNT_SPREAD)));
  const cdf = new Float64Array(rates.length);
  let running = 0;
  for (let i = 0; i < rates.length; i += 1) cdf[i] = running += rates[i] as number;
  const last = cdf[cdf.length - 1] as number;
  for (let i = 0; i < cdf.length; i += 1) cdf[i] = (cdf[i] as number) / last;
  const out: number[] = [];
  for (let tries = 0; tries < n * 30; tries += 1) {
    if (out.length >= n) break;
    const v = rng.random();
    // np.searchsorted(cdf, v): the first index whose value is >= v
    let lo = 0;
    let hi = cdf.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if ((cdf[mid] as number) < v) lo = mid + 1;
      else hi = mid;
    }
    const t = (grid[lo] as number) + rng.uniform(0, POISSON_STEP);
    if (t < duration && out.every((o) => Math.abs(t - o) >= minGap)) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

/** `_jittered`. */
function jittered(
  duration: number,
  blocks: readonly number[],
  scale: Automation,
  rng: NumpyGenerator,
) {
  const out: number[] = [];
  let t = rng.uniform(0, 5);
  while (t < duration) {
    const rate = lam(t, blocks, scale);
    if (rate <= 0) {
      t += 1;
      continue;
    }
    out.push(t);
    t += (1 / rate) * (1 + rng.uniform(-DEFAULT_JITTER, DEFAULT_JITTER));
  }
  return out;
}

/** `_onsets`: [(onset, duration)] for one intermittent layer. */
function onsets(layer: EventLayer, duration: number, scale: Automation, rng: NumpyGenerator) {
  const timing = layer.timing;
  const blocks = rateBlocks(timing, duration, rng);
  const dur = () => Math.max(0.02, sample(timing.event_duration_s ?? 1, rng));
  const gap = timing.min_gap_s ?? 0;
  if (timing.pattern === 'poisson') {
    return poisson(duration, blocks, scale, rng, 1, gap).map((t) => [t, dur()] as const);
  }
  if (timing.pattern === 'jittered-periodic') {
    return jittered(duration, blocks, scale, rng).map((t) => [t, dur()] as const);
  }
  const cluster = timing.cluster as NonNullable<EventLayer['timing']['cluster']>;
  const out: (readonly [number, number])[] = [];
  for (const t0 of poisson(duration, blocks, scale, rng, Math.max(1, mean(cluster.size)), gap)) {
    let t = t0;
    const size = Math.max(1, roundHalfEven(sample(cluster.size, rng)));
    for (let k = 0; k < size; k += 1) {
      const d = dur();
      out.push([t, d]);
      t += d + Math.max(0, sample(cluster.gap_s, rng));
    }
  }
  return out;
}

type Spatial = ManifestLayer['spatial'] & {
  readonly distance_m?: Distribution;
  readonly movement?: { readonly type?: string; readonly speed_deg_per_s?: Distribution };
};

/** `_make_event`. */
function makeEvent(
  layer: EventLayer,
  onset: number,
  dur: number,
  rng: NumpyGenerator,
  seed: number,
  idx: number,
  recent: number[],
  triggeredBy: string | null,
  keys: readonly (string | number)[],
): PieceEvent {
  const sp = layer.spatial as Spatial;
  const variation = layer.variation ?? {};
  const nvar = Math.max(1, variation.min_variants ?? 1);
  const window = variation.no_repeat_within ?? 0;
  const avoid = new Set(window ? recent.slice(-window) : []);
  const open = Array.from({ length: nvar }, (_, v) => v).filter((v) => !avoid.has(v));
  const variant = rng.choice(open.length ? open : Array.from({ length: nvar }, (_, v) => v));
  recent.push(variant);
  const movement = sp.movement ?? {};
  let speed = 0;
  if (
    ['drift', 'pass-by', 'random-walk'].includes(movement.type ?? '') &&
    movement.speed_deg_per_s !== undefined
  ) {
    speed = sample(movement.speed_deg_per_s, rng) * (rng.random() < 0.5 ? 1 : -1);
  }
  const gain = sample(layer.level.gain_db, rng) + sample(variation.gain_jitter_db ?? 0, rng);
  const azimuth = sample(sp.azimuth_deg, rng);
  const elevation = sample(sp.elevation_deg ?? 0, rng);
  const distance = sample(sp.distance_m ?? 1, rng);
  const pitch = 2 ** (sample(variation.pitch_semitones ?? 0, rng) / 12);
  const stretch = sample(variation.time_stretch ?? 1, rng);
  const lowpass = variation.lowpass_hz !== undefined ? sample(variation.lowpass_hz, rng) : null;
  return {
    layer: layer.id,
    onset_s: roundTo(onset, 4),
    duration_s: roundTo(dur, 4),
    gain_db: gain,
    azimuth_deg: azimuth,
    elevation_deg: elevation,
    distance_m: distance,
    pitch_ratio: pitch,
    stretch,
    lowpass_hz: lowpass,
    variant,
    seed: rngFor(seed, layer.id, 'event', idx, ...keys).integers(0, 2 ** 31),
    speed_deg_per_s: speed,
    triggered_by: triggeredBy,
  };
}

/** `_enforce_min_gap`. */
function enforceMinGap(events: readonly PieceEvent[], gap: number): PieceEvent[] {
  const out: PieceEvent[] = [];
  for (const e of [...events].sort((a, b) => a.onset_s - b.onset_s)) {
    const last = out[out.length - 1];
    if (last && e.onset_s - last.onset_s < gap && e.triggered_by === null) continue;
    out.push(e);
  }
  return out;
}

/** `_enforce_max_simultaneous`. */
function enforceMaxSimultaneous(events: readonly PieceEvent[], k: number): PieceEvent[] {
  const out: PieceEvent[] = [];
  for (const e of [...events].sort((a, b) => a.onset_s - b.onset_s)) {
    const active = out.filter((x) => x.onset_s + x.duration_s > e.onset_s);
    if (active.length < k) out.push(e);
  }
  return out;
}

/** `_defer`: move each event past the blockers it overlaps; drop it if that takes too long. */
function defer(
  events: readonly PieceEvent[],
  blockers: readonly PieceEvent[],
  rng: NumpyGenerator,
) {
  const out: PieceEvent[] = [];
  for (const e of events) {
    const original = e.onset_s;
    let placed = false;
    for (let i = 0; i < 8; i += 1) {
      const clash = blockers.find(
        (b) => b.onset_s < e.onset_s + e.duration_s && e.onset_s < b.onset_s + b.duration_s,
      );
      if (!clash) {
        placed = true;
        break;
      }
      e.onset_s = roundTo(clash.onset_s + clash.duration_s + rng.uniform(0.5, 2.0), 4);
    }
    if (!placed) continue;
    if (e.onset_s - original <= MAX_DEFER_S) out.push(e);
  }
  return out;
}

const stableSortByOnset = (events: PieceEvent[]) => events.sort((a, b) => a.onset_s - b.onset_s);

/**
 * `compile_timeline(manifest, duration_s, cycle)`'s events: one fixed piece, or one cycle of an
 * endless piece (onsets relative to the cycle's start), by intermittent layer. Each cycle has its
 * own random streams.
 */
export function compileEvents(
  manifest: Manifest,
  automation: ReadonlyMap<string, Record<AutomatedParameter, Automation>>,
  duration: number,
  cycle = 0,
): Map<string, PieceEvent[]> {
  const keys: readonly (string | number)[] = cycle === 0 ? [] : ['cycle', cycle];
  const seed = manifest.seed;
  const layers = new Map(manifest.layers.map((l) => [l.id, l as EventLayer]));
  const events = new Map<string, PieceEvent[]>();
  const recents = new Map<string, number[]>();

  // 1. base events
  for (const [lid, layer] of layers) {
    if (layer.behaviour !== 'intermittent') continue;
    const rng = rngFor(seed, lid, 'onsets', ...keys);
    const recent: number[] = [];
    recents.set(lid, recent);
    const scale = automation.get(lid)?.events_per_minute_scale as Automation;
    events.set(
      lid,
      onsets(layer, duration, scale, rng).map(([t, d], i) =>
        makeEvent(layer, t, d, rng, seed, i, recent, null, keys),
      ),
    );
  }

  // 2. causal triggers (source events spawn target events)
  for (const [lid, layer] of layers) {
    (layer.triggers ?? []).forEach((trigger, k) => {
      const target = layers.get(trigger.layer) as EventLayer;
      const rng = rngFor(seed, lid, 'trigger', k, ...keys);
      const spawned: PieceEvent[] = [];
      for (const e of events.get(lid) ?? []) {
        if (rng.random() >= trigger.probability) continue;
        const t0 = e.onset_s + sample(trigger.delay_s, rng);
        // spawned events thin out exponentially (a shaken canopy sheds most water first)
        const spread = Math.min(e.duration_s * 0.6, 4);
        const count = Math.max(1, roundHalfEven(sample(trigger.count ?? 1, rng)));
        for (let j = 0; j < count; j += 1) {
          const t = t0 + Math.min(rng.exponential(spread / 1.5), spread * 2.5);
          if (t < duration) {
            const d = Math.max(0.02, sample(target.timing.event_duration_s ?? 0.2, rng));
            spawned.push(
              makeEvent(
                target,
                t,
                d,
                rng,
                seed,
                100000 + spawned.length,
                recents.get(target.id) as number[],
                lid,
                keys,
              ),
            );
          }
        }
      }
      (events.get(target.id) as PieceEvent[]).push(...spawned);
    });
  }

  // 3. constraints, in manifest order (later layers defer to earlier ones)
  const finalised = new Map<string, PieceEvent[]>();
  for (const [lid, layer] of layers) {
    const own = events.get(lid);
    if (!own) continue;
    let ev = enforceMinGap(own, layer.timing.min_gap_s ?? 0);
    if (layer.constraints?.max_simultaneous !== undefined) {
      ev = enforceMaxSimultaneous(ev, layer.constraints.max_simultaneous);
    }
    const blockers = (layer.constraints?.avoid_overlap_with ?? []).flatMap(
      (other) => finalised.get(other) ?? [],
    );
    if (blockers.length) ev = defer(ev, blockers, rngFor(seed, lid, 'defer', ...keys));
    finalised.set(lid, stableSortByOnset(ev.filter((e) => e.onset_s < duration)));
  }
  return finalised;
}
