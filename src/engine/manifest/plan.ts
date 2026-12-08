/**
 * The aura-studio engine's decisions, ported (ADR 0027, manifest-player ticket 03): given a
 * manifest, its catalogue entries and a time range, which recording each continuous segment plays
 * and from where, how segments join, the layers' gain automation, drift and placement. The same
 * plan as `python -m soundscape plan` (`soundscape-plan/1`), decision for decision, held to plans
 * exported by the Python engine itself (`plan.test.ts`, fixtures from
 * `tools/manifest-player/fixtures.sh`).
 *
 * Every value is in frames at the manifest's sample rate, from the catalogue's frame counts, and
 * never from a decoded buffer (an MP3 decoder's delay would shift every offset). The one value not
 * ported is a slice's RMS gain, which needs the audio: the player measures it (ticket 04).
 *
 * Each function names the Python it follows (`soundscape/render/engine.py`, `timeline.py`,
 * `assets.py`, `dist.py`). A change there bumps `ENGINE_DECISIONS_VERSION`, and the conformance
 * test fails until this file follows.
 *
 * Not ported yet: intermittent (event) layers and normal-distributed values (ticket 10).
 */
import { type NumpyGenerator, rngFor } from './numpy-random.ts';
import { compileEvents, mean, type PieceEvent, sample } from './timeline.ts';

/** The version of the Python engine's decisions this port implements (2: a composed take's wrap is contiguous). */
export const ENGINE_DECISIONS_VERSION = 2;
export const PLAN_FORMAT = 'soundscape-plan/1';
/** Continuous layers play in segments of this length ... */
export const SEGMENT_S = 60;
/** ... each overlapping the next by this much, where they crossfade. */
export const SEGMENT_XFADE_S = 10;
/** Every recording slice is brought to this RMS before the layer's gain (−20 dBFS). */
export const REF_RMS = 0.1;

/** The eased fraction between two drift points: zero slope at each end (Python's cosine). */
function cosineMix(fraction: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * fraction);
}

/** `timeline.py`'s ramp shapes. */
export type Curve = 'linear' | 's-curve' | 'exponential';

/** A value or a distribution, as the manifest gives it (`dist.py`). */
export type Distribution =
  | number
  | { readonly dist: 'const'; readonly value: number }
  | { readonly dist: 'choose'; readonly choices: readonly number[] }
  | { readonly dist: 'uniform'; readonly min: number; readonly max: number }
  | { readonly dist: 'normal'; readonly mean: number; readonly std: number }
  | {
      readonly dist: 'truncnorm';
      readonly mean: number;
      readonly std: number;
      readonly min: number;
      readonly max: number;
    };

export interface ManifestSource {
  readonly type: 'recording' | 'procedural' | 'generative' | 'hybrid';
  readonly model?: string;
  readonly asset_ids?: readonly string[];
  readonly search?: {
    readonly text: string;
    readonly tags?: readonly string[];
    readonly exclude_tags?: readonly string[];
  };
  readonly requirements?: {
    readonly licence?: readonly string[];
    readonly min_sample_rate?: number;
    readonly min_duration_s?: number;
    readonly max_noise_floor_dbfs?: number;
  };
  readonly fallbacks?: readonly ManifestSource[];
  readonly components?: readonly ManifestComponent[];
}

export interface ManifestComponent {
  readonly source: ManifestSource;
  readonly gain_db: number;
  readonly band_hz?: readonly [number, number];
}

export interface ManifestLayer {
  readonly id: string;
  readonly behaviour: 'continuous' | 'intermittent';
  /** What it is, in words ("Canopy wind (recorded)"). */
  readonly name?: string;
  /** bed, texture, event, …: what the layer is to the scene. */
  readonly role?: string;
  readonly source: ManifestSource;
  readonly level: { readonly gain_db: Distribution };
  readonly spatial: {
    readonly azimuth_deg: Distribution;
    readonly elevation_deg?: Distribution;
    readonly width?: number;
  };
  readonly processing?: {
    readonly highpass_hz?: number;
    readonly lowpass_hz?: number;
    readonly reverb_send?: number;
  };
  readonly continuity?: {
    readonly order?: 'random' | 'sequential';
    readonly crossfade_s?: number;
    readonly gain_drift_db?: number;
    readonly drift_period_s?: Distribution;
  };
}

export interface Manifest {
  readonly id: string;
  readonly seed: number;
  readonly duration:
    | { readonly mode: 'endless'; readonly cycle_seconds: number }
    | { readonly mode: 'fixed'; readonly seconds: number };
  readonly mix: {
    readonly output: { readonly sample_rate: number };
    readonly master?: {
      readonly highpass_hz?: number;
      readonly lowpass_hz?: number;
      readonly spectral_tilt_db_per_octave?: number;
    };
  };
  readonly layers: readonly ManifestLayer[];
  readonly evolution?: {
    readonly phases?: readonly {
      readonly start_s: number;
      readonly modulations?: readonly {
        readonly layer: string;
        readonly parameter: AutomatedParameter;
        readonly to: number;
        readonly ramp_s: number;
        readonly curve?: Curve;
      }[];
    }[];
  };
  readonly provenance: { readonly revision: number };
}

/** A curator-marked stretch of a recording, in seconds of the original. */
export interface AssetRegion {
  readonly start_s: number;
  readonly end_s: number;
}

/**
 * A catalogue entry, as aura-studio writes it, with `frames`: the recording's length at the
 * manifest's sample rate after the engine's resampling (`resample_poly`), from the import.
 */
export interface CatalogueAsset {
  readonly id: string;
  readonly origin?: string;
  readonly tags: readonly string[];
  readonly licence: { readonly type: string };
  readonly technical: {
    readonly duration_s: number;
    readonly sample_rate: number;
    readonly noise_floor_dbfs?: number;
  };
  readonly quality?: { readonly rating?: number };
  readonly segments?: readonly AssetRegion[] | null;
  readonly frames: number | null;
}

// ---------- distributions (dist.py) ----------

/** `sample(d, rng)` (`dist.py`; in `timeline.ts`, with numpy's normal and truncnorm). */
export function sampleDistribution(d: Distribution, rng: NumpyGenerator): number {
  return sample(d, rng);
}

/** `mean(d)`. */
export function distributionMean(d: Distribution): number {
  return mean(d);
}

// ---------- automation (timeline.py) ----------

export type AutomatedParameter =
  'gain_db' | 'events_per_minute_scale' | 'lowpass_hz' | 'reverb_send' | 'width';

/** A ramp: `[t0, t1, v0, v1, curve]`, in cycle time. */
export type AutomationSegment = [number, number, number, number, Curve];

/** `_shape(x, curve)`. */
function shape(x: number, curve: Curve): number {
  const u = Math.min(Math.max(x, 0), 1);
  if (curve === 's-curve') return 0.5 - 0.5 * Math.cos(Math.PI * u);
  if (curve === 'exponential') return (Math.exp(3 * u) - 1) / (Math.exp(3) - 1);
  return u;
}

/** `Automation`: piecewise ramps for one parameter of one layer. */
export class Automation {
  readonly segments: AutomationSegment[] = [];

  constructor(readonly base: number) {}

  /** The value at `t` seconds into the cycle (for an endless piece, `t % cycle_s`). */
  value(t: number): number {
    let v = this.base;
    for (const [t0, t1, v0, v1, curve] of this.segments) {
      if (t < t0) break;
      v = t >= t1 || t1 === t0 ? v1 : v0 + (v1 - v0) * shape((t - t0) / (t1 - t0), curve);
    }
    return v;
  }
}

/** `build_automation(manifest)`. */
export function buildAutomation(
  manifest: Manifest,
): Map<string, Record<AutomatedParameter, Automation>> {
  const out = new Map<string, Record<AutomatedParameter, Automation>>();
  for (const layer of manifest.layers) {
    out.set(layer.id, {
      gain_db: new Automation(distributionMean(layer.level.gain_db)),
      events_per_minute_scale: new Automation(1),
      lowpass_hz: new Automation(layer.processing?.lowpass_hz ?? 20000),
      reverb_send: new Automation(layer.processing?.reverb_send ?? 0),
      width: new Automation(layer.spatial.width ?? 0),
    });
  }
  const phases = [...(manifest.evolution?.phases ?? [])].sort((a, b) => a.start_s - b.start_s);
  for (const phase of phases) {
    for (const m of phase.modulations ?? []) {
      const automation = out.get(m.layer)?.[m.parameter];
      if (!automation) throw new Error(`evolution modulates an unknown layer: ${m.layer}`);
      const current = automation.value(phase.start_s);
      automation.segments.push([
        phase.start_s,
        phase.start_s + m.ramp_s,
        current,
        m.to,
        m.curve ?? 'linear',
      ]);
    }
  }
  return out;
}

// ---------- source resolution (assets.py) ----------

/** The engine's continuous procedural models (`models.CONTINUOUS_MODELS`). */
export const CONTINUOUS_MODELS: ReadonlySet<string> = new Set([
  'rain.canopy-hiss',
  'ambience.pink-noise-bed',
  'drip.granular-cloud',
  'water.bubble-stream',
  'rain.membrane-patter',
  'sea.swell-rumble',
]);

export interface Resolution {
  readonly method: 'recording' | 'procedural';
  readonly source: ManifestSource;
  /** Recording: the assets in the order the engine cycles through them. */
  readonly assets: readonly CatalogueAsset[];
}

/**
 * `Catalogue.find(source)`: the pinned assets (or a tag search's), in catalogue order, filtered
 * by the source's requirements, best-rated first (a stable sort, so ties keep catalogue order).
 */
export function findAssets(
  source: ManifestSource,
  catalogue: readonly CatalogueAsset[],
): CatalogueAsset[] {
  const req = source.requirements ?? {};
  const licences = new Set(req.licence ?? ['CC0', 'CC-BY', 'owned', 'licensed']);
  const pinned = source.asset_ids ?? [];
  let pool: CatalogueAsset[];
  if (pinned.length) {
    pool = catalogue.filter((a) => pinned.includes(a.id));
  } else {
    const want = source.search?.tags ?? [];
    const avoid = source.search?.exclude_tags ?? [];
    pool = catalogue.filter(
      (a) => want.every((t) => a.tags.includes(t)) && !avoid.some((t) => a.tags.includes(t)),
    );
  }
  return pool
    .filter((a) => {
      const t = a.technical;
      if (!licences.has(a.licence.type)) return false;
      if (t.sample_rate < (req.min_sample_rate ?? 0)) return false;
      if (t.duration_s < (req.min_duration_s ?? 0)) return false;
      if (
        req.max_noise_floor_dbfs !== undefined &&
        (t.noise_floor_dbfs ?? 0) > req.max_noise_floor_dbfs
      )
        return false;
      return true;
    })
    .sort((a, b) => (b.quality?.rating ?? 3) - (a.quality?.rating ?? 3));
}

/** The engine's event procedural models (`models.EVENT_MODELS`). */
export const EVENT_MODELS: ReadonlySet<string> = new Set([
  'drip.leaf-impact',
  'drip.resonant-plop',
  'drip.membrane-thud',
  'wind.canopy-gust',
  'foliage.rustle',
]);

/** `Resolver.resolve_leaf`: the source, then its fallbacks (models by the layer's behaviour). */
function resolveLeaf(
  source: ManifestSource,
  catalogue: readonly CatalogueAsset[],
  models: ReadonlySet<string> = CONTINUOUS_MODELS,
): Resolution | null {
  for (const candidate of [source, ...(source.fallbacks ?? [])]) {
    if (candidate.type === 'recording') {
      const assets = findAssets(candidate, catalogue);
      if (assets.length) return { method: 'recording', source: candidate, assets };
    } else if (candidate.type === 'procedural') {
      if (models.has(candidate.model ?? '')) {
        return { method: 'procedural', source: candidate, assets: [] };
      }
    }
    // generative: no provider in AURA, as in a render without one
  }
  return null;
}

/** One component a layer renders: `(component_meta, resolution)` from `Resolver.resolve`. */
export interface UsedComponent {
  readonly component: ManifestComponent | null;
  readonly resolution: Resolution;
}

/** `Engine.used[layer]`: the layer's components that resolve, in manifest order. */
export function resolveLayer(
  layer: ManifestLayer,
  catalogue: readonly CatalogueAsset[],
): UsedComponent[] {
  const models = layer.behaviour === 'continuous' ? CONTINUOUS_MODELS : EVENT_MODELS;
  const pairs: [ManifestComponent | null, Resolution | null][] =
    layer.source.type === 'hybrid'
      ? (layer.source.components ?? []).map((c) => [c, resolveLeaf(c.source, catalogue, models)])
      : [[null, resolveLeaf(layer.source, catalogue, models)]];
  return pairs.flatMap(([component, resolution]) =>
    resolution ? [{ component, resolution }] : [],
  );
}

// ---------- decisions (engine.py) ----------

export type RecordingOrder = 'random' | 'sequential' | 'loop';

/** `RecordingChoice`: which stretch of a recording one continuous segment plays. */
export interface RecordingChoice {
  readonly asset: CatalogueAsset;
  /** The curator region played from (offsets count from its start); null for the whole file. */
  readonly region: AssetRegion | null;
  readonly order: RecordingOrder;
  /** Frames into the region (loop: where the first pass starts). */
  readonly offset: number;
  /** Loop only: crossfade frames at each wrap. */
  readonly xfade: number;
}

export interface SegmentComponent {
  readonly k: number;
  readonly component: ManifestComponent | null;
  readonly resolution: Resolution;
  readonly choice: RecordingChoice | null;
}

/** The decisions for one manifest, as the Python `Engine` makes them (no audio). */
export class ManifestDecisions {
  readonly sampleRate: number;
  readonly endless: boolean;
  /** Cycle length (endless) or the piece's length (fixed), in seconds. */
  readonly span: number;
  readonly layers: ReadonlyMap<string, ManifestLayer>;
  readonly used: ReadonlyMap<string, readonly UsedComponent[]>;
  readonly automation: ReadonlyMap<string, Record<AutomatedParameter, Automation>>;

  constructor(
    readonly manifest: Manifest,
    catalogue: readonly CatalogueAsset[],
    sampleRate?: number,
  ) {
    this.sampleRate = sampleRate ?? manifest.mix.output.sample_rate;
    const d = manifest.duration;
    this.endless = d.mode === 'endless';
    this.span = d.mode === 'endless' ? d.cycle_seconds : d.seconds;
    this.layers = new Map(manifest.layers.map((l) => [l.id, l]));
    this.used = new Map(manifest.layers.map((l) => [l.id, resolveLayer(l, catalogue)]));
    this.automation = buildAutomation(manifest);
  }

  private layer(id: string): ManifestLayer {
    const layer = this.layers.get(id);
    if (!layer) throw new Error(`no layer ${id}`);
    return layer;
  }

  private usedBy(id: string): readonly UsedComponent[] {
    return this.used.get(id) ?? [];
  }

  /** `_segment_len()`: a segment and its crossfade, in frames. */
  segmentLength(): number {
    return Math.round((SEGMENT_S + SEGMENT_XFADE_S) * this.sampleRate);
  }

  private segmentStep(): number {
    return Math.round(SEGMENT_S * this.sampleRate);
  }

  /** `_segment_plan(layer, i)`. */
  segmentPlan(layerId: string, i: number): SegmentComponent[] {
    const layer = this.layer(layerId);
    const n = this.segmentLength();
    return this.usedBy(layerId).map(({ component, resolution }, k) => {
      const rng = rngFor(this.manifest.seed, layerId, 'segment', i, k);
      const choice =
        resolution.method === 'recording'
          ? this.recordingChoice(layer, resolution, i, n, rng)
          : null;
      return { k, component, resolution, choice };
    });
  }

  /** `_region_audio(a, region)`'s length: numpy's slice, clamped to the recording. */
  regionFrames(asset: CatalogueAsset, region: AssetRegion | null): number {
    const frames = assetFrames(asset);
    if (!region) return frames;
    const start = Math.min(Math.trunc(region.start_s * this.sampleRate), frames);
    const end = Math.min(Math.trunc(region.end_s * this.sampleRate), frames);
    return Math.max(0, end - start);
  }

  /** `_recording_choice(layer, res, i, n, rng)`. */
  recordingChoice(
    layer: ManifestLayer,
    resolution: Resolution,
    i: number,
    n: number,
    rng: NumpyGenerator,
  ): RecordingChoice {
    const assets = resolution.assets;
    const asset = assets[i % assets.length] as CatalogueAsset;
    const regions = (asset.segments ?? []).filter(
      (r) => (r.end_s - r.start_s) * this.sampleRate >= n,
    );
    const region = regions.length
      ? (regions[Math.floor(i / assets.length) % regions.length] as AssetRegion)
      : null;
    const length = this.regionFrames(asset, region);
    const seq = this.sequentialSteps(layer, length, n);
    if (seq) {
      const k = Math.floor(i / assets.length);
      return {
        asset,
        region,
        order: 'sequential',
        offset: (k % seq) * this.segmentStep(),
        xfade: 0,
      };
    }
    if (length > n) {
      const span = length - n;
      const recent: number[] = [];
      for (let j = Math.max(0, i - 4); j < i; j += 1)
        recent.push(this.recentOffset(layer.id, j, span));
      let offset = rng.integers(0, span + 1);
      for (let tries = 0; tries < 20; tries += 1) {
        if (recent.every((r) => Math.abs(offset - r) > n)) break;
        offset = rng.integers(0, span + 1);
      }
      return { asset, region, order: 'random', offset, xfade: 0 };
    }
    const xfade = Math.min(
      Math.trunc((layer.continuity?.crossfade_s ?? 4) * this.sampleRate),
      Math.floor(length / 4),
    );
    return {
      asset,
      region,
      order: 'loop',
      offset: rng.integers(0, Math.max(1, length - xfade)),
      xfade,
    };
  }

  /** `_seq_steps(layer, L, n)`: slices per pass in sequential order (0: not sequential). */
  sequentialSteps(layer: ManifestLayer, length: number, n: number): number {
    if (layer.continuity?.order !== 'sequential' || length < n) return 0;
    const steps = Math.floor((length - n) / this.segmentStep()) + 1;
    return steps >= 2 ? steps : 0;
  }

  /**
   * `_seq_contiguous(layer, i)`: segment i continues segment i − 1 on the same audio (sequential
   * order, one recording, not the wrap back to its start), so their join is a complementary
   * fade of identical audio rather than a crossfade. A composed take (aura-studio ADR-028)
   * is its loop plus the loop's own first SEGMENT_XFADE_S, so where its last slice ends exactly
   * at the file's end its wrap is contiguous too.
   */
  sequentialContiguous(layerId: string, i: number): boolean {
    const layer = this.layer(layerId);
    if (i <= 0 || layer.continuity?.order !== 'sequential') return false;
    const used = this.usedBy(layerId);
    const recordings = used.filter((u) => u.resolution.method === 'recording');
    if (recordings.length !== 1 || used.length !== 1) return false;
    const assets = (recordings[0] as UsedComponent).resolution.assets;
    if (assets.length !== 1) return false;
    const asset = assets[0] as CatalogueAsset;
    const regions = asset.segments ?? [];
    if (regions.length > 1) return false;
    // as Python measures it here: the region's length in seconds, truncated once
    const region = regions[0];
    const length = region
      ? Math.trunc((region.end_s - region.start_s) * this.sampleRate)
      : assetFrames(asset);
    const n = this.segmentLength();
    const steps = this.sequentialSteps(layer, length, n);
    if (steps === 0) return false;
    const wrapsOnItself = asset.origin === 'composed' && (length - n) % this.segmentStep() === 0;
    return i % steps !== 0 || wrapsOnItself;
  }

  /** `_rec_offset(lid, j, span)`: the offset segment j's first draw gives, for avoidance. */
  private recentOffset(layerId: string, j: number, span: number): number {
    return rngFor(this.manifest.seed, layerId, 'segment', j, 0).integers(0, span + 1);
  }

  /** `_placement(layer)`: a continuous layer's static azimuth and elevation, in degrees. */
  placement(layerId: string): { azimuthDeg: number; elevationDeg: number } {
    const spatial = this.layer(layerId).spatial;
    const rng = rngFor(this.manifest.seed, layerId, 'placement');
    const azimuthDeg = sampleDistribution(spatial.azimuth_deg, rng);
    return { azimuthDeg, elevationDeg: sampleDistribution(spatial.elevation_deg ?? 0, rng) };
  }

  /** `_drift_period(layer)`: seconds between the drift curve's random points. */
  driftPeriod(layerId: string): number {
    const period = this.layer(layerId).continuity?.drift_period_s ?? 60;
    return sampleDistribution(period, rngFor(this.manifest.seed, layerId, 'drift-period'));
  }

  /** `_drift_point(lid, k)`: the drift curve at k periods, in [−1, 1). */
  driftPoint(layerId: string, k: number): number {
    return rngFor(this.manifest.seed, layerId, 'drift', k).uniform(-1, 1);
  }

  /**
   * `_drift`: the curve at absolute time `t`, cosine-interpolated between its points. The layer's
   * gain is its automation plus `gain_drift_db / 2` times this.
   */
  driftAt(layerId: string, t: number, period = this.driftPeriod(layerId)): number {
    const x = t / period;
    const k = Math.floor(x);
    const f = cosineMix(x - k);
    return this.driftPoint(layerId, k) * (1 - f) + this.driftPoint(layerId, k + 1) * f;
  }

  /**
   * `_continuous`'s gain: the layer's automation plus `gain_drift_db / 2` times its drift curve.
   * `driftPoints` optionally caches the curve's integer points (the player's run does, so a long
   * session computes each point once rather than at every scheduled step).
   */
  layerGainDb(layerId: string, t: number, driftPoints?: Map<number, number>): number {
    const db = this.gainDb(layerId, t);
    const depth = this.layer(layerId).continuity?.gain_drift_db;
    if (!depth) return db;
    const period = this.driftPeriod(layerId);
    if (!period) return db;
    const x = t / period;
    const k = Math.floor(x);
    const point = (j: number): number => {
      if (!driftPoints) return this.driftPoint(layerId, j);
      let value = driftPoints.get(j);
      if (value === undefined) {
        value = this.driftPoint(layerId, j);
        driftPoints.set(j, value);
        if (driftPoints.size > 16) {
          const oldest = driftPoints.keys().next().value;
          if (oldest !== undefined) driftPoints.delete(oldest);
        }
      }
      return value;
    };
    const f = cosineMix(x - k);
    return db + (depth / 2) * (point(k) * (1 - f) + point(k + 1) * f);
  }

  private readonly cycles = new Map<number, Map<string, PieceEvent[]>>();

  /** `_timeline_for(cycle)`'s events: one cycle of an endless piece, or the whole fixed piece. */
  eventsOfCycle(cycle: number): Map<string, PieceEvent[]> {
    const key = this.endless ? cycle : 0;
    let events = this.cycles.get(key);
    if (!events) {
      events = compileEvents(this.manifest, this.automation, this.span, key);
      this.cycles.set(key, events);
      if (this.cycles.size > 4) this.cycles.delete(this.cycles.keys().next().value as number);
    }
    return events;
  }

  /**
   * `events_between(a, b)`: events with onset in [a, b), absolute times, by intermittent layer.
   * Endless: cycles stitched, a cycle's first events kept clear of the last one's by `min_gap_s`.
   */
  eventsBetween(a: number, b: number): Map<string, PieceEvent[]> {
    const out = new Map<string, PieceEvent[]>();
    for (const layer of this.manifest.layers)
      if (layer.behaviour === 'intermittent') out.set(layer.id, []);
    if (!this.endless) {
      for (const [lid, events] of this.eventsOfCycle(0)) {
        out.set(
          lid,
          events.filter((e) => a <= e.onset_s && e.onset_s < b),
        );
      }
      return out;
    }
    const first = Math.max(0, Math.floor(a / this.span));
    const last = Math.floor(Math.max(a, b - 1e-9) / this.span);
    for (let c = first; c <= last; c += 1) {
      const events = this.eventsOfCycle(c);
      const base = c * this.span;
      const previous = c > 0 ? this.eventsOfCycle(c - 1) : null;
      for (const [lid, list] of events) {
        const layer = this.layer(lid) as ManifestLayer & { timing?: { min_gap_s?: number } };
        const gap = layer.timing?.min_gap_s ?? 0;
        const before = previous?.get(lid);
        const lastPrevious = before?.length
          ? (before[before.length - 1] as PieceEvent).onset_s - this.span
          : -1e9;
        for (const e of list) {
          if (e.onset_s - lastPrevious < gap && e.triggered_by === null) continue;
          const t = e.onset_s + base;
          if (a <= t && t < b) out.get(lid)?.push({ ...e, onset_s: t });
        }
      }
    }
    return out;
  }

  /** `_phrase_pool`: every usable phrase across a recording component's assets. */
  phrasePool(layerId: string, resolution: Resolution): [CatalogueAsset, AssetRegion][] {
    const layer = this.layer(layerId) as ManifestLayer & {
      timing?: { event_duration_s?: Distribution };
    };
    const d = layer.timing?.event_duration_s;
    let hi: number | undefined;
    if (typeof d === 'number') hi = d;
    else if (d && 'max' in d) hi = d.max;
    else if (d && 'mean' in d) hi = d.mean;
    const pool = resolution.assets.flatMap((a) =>
      (a.segments?.length ? a.segments : [{ start_s: 0, end_s: a.technical.duration_s }]).map(
        (sg) => [a, sg] as [CatalogueAsset, AssetRegion],
      ),
    );
    if (hi) {
      const limit = 1.5 * hi;
      const fit = pool.filter(([, sg]) => sg.end_s - sg.start_s <= limit);
      if (fit.length) return fit;
    }
    return pool;
  }

  private readonly assignments = new Map<string, Map<number, number>>();

  /**
   * `_phrase_assignment`: event seed → phrase index for one cycle, never reusing a phrase until
   * about half the pool has been heard.
   */
  phraseAssignment(layerId: string, resolution: Resolution, cycle: number): Map<number, number> {
    // keyed by layer and cycle alone, as Python's cache is: a layer's second recording component
    // reuses the first one's assignment
    const key = `${layerId}:${cycle}`;
    const known = this.assignments.get(key);
    if (known) return known;
    const layer = this.layer(layerId) as ManifestLayer & {
      variation?: { no_repeat_within?: number };
    };
    const poolN = this.phrasePool(layerId, resolution).length;
    const k = Math.min(
      poolN - 1,
      Math.max(layer.variation?.no_repeat_within ?? 0, Math.floor(poolN / 2)),
    );
    const rng = rngFor(this.manifest.seed, layerId, 'phrases', cycle);
    let recent: number[] = [];
    if (cycle > 0 && this.endless) {
      const previous = this.eventsOfCycle(cycle - 1).get(layerId) ?? [];
      const prng = rngFor(this.manifest.seed, layerId, 'phrases', cycle - 1);
      recent = k > 0 ? previous.map(() => prng.integers(0, poolN)).slice(-k) : [];
    }
    const out = new Map<number, number>();
    for (const e of this.eventsOfCycle(cycle).get(layerId) ?? []) {
      const avoid = new Set(k > 0 ? recent.slice(-k) : []);
      const open = Array.from({ length: poolN }, (_, i) => i).filter((i) => !avoid.has(i));
      const i = rng.choice(open.length ? open : Array.from({ length: poolN }, (_, j) => j));
      recent.push(i);
      out.set(e.seed, i);
    }
    this.assignments.set(key, out);
    if (this.assignments.size > 32)
      this.assignments.delete(this.assignments.keys().next().value as string);
    return out;
  }

  /** `_phrase_for`: the phrase an event plays from a recording component. */
  phraseFor(layerId: string, resolution: Resolution, e: PieceEvent): [CatalogueAsset, AssetRegion] {
    const pool = this.phrasePool(layerId, resolution);
    const cycle = this.endless ? Math.floor(e.onset_s / this.span) : 0;
    const index =
      this.phraseAssignment(layerId, resolution, cycle).get(e.seed) ?? e.seed % pool.length;
    return pool[index] as [CatalogueAsset, AssetRegion];
  }

  /** A layer's gain automation at absolute time `t` (cycles wrap for an endless piece). */
  gainDb(layerId: string, t: number): number {
    const automation = this.automation.get(layerId)?.gain_db;
    if (!automation) throw new Error(`no layer ${layerId}`);
    return automation.value(this.endless ? t % this.span : t);
  }
}

/** An asset's frame count at the manifest's rate; an asset the import didn't measure can't play. */
function assetFrames(asset: CatalogueAsset): number {
  if (asset.frames === null) throw new Error(`asset ${asset.id} has no frame count`);
  return asset.frames;
}

// ---------- the plan (plan.py) ----------

/** `segment_range(from_s, to_s)`: continuous segments overlapping [from_s, to_s). */
export function segmentRange(fromS: number, toS: number): number[] {
  const i0 = Math.max(0, Math.floor((fromS - SEGMENT_XFADE_S) / SEGMENT_S));
  const i1 = Math.max(i0, Math.ceil(toS / SEGMENT_S));
  return Array.from({ length: i1 - i0 }, (_, j) => i0 + j);
}

export interface PlanRegion extends AssetRegion {
  readonly start_frame: number;
  readonly end_frame: number;
}

export interface PlanComponent {
  readonly k: number;
  readonly method: 'recording' | 'procedural';
  readonly gain_db?: number;
  readonly band_hz?: readonly [number, number];
  readonly model?: string;
  readonly asset?: string;
  readonly region?: PlanRegion | null;
  readonly order?: RecordingOrder;
  readonly offset_frames?: number;
  readonly contiguous_in?: boolean;
  readonly contiguous_out?: boolean;
  readonly loop_xfade_frames?: number;
}

export interface PlanSegment {
  readonly index: number;
  readonly start_s: number;
  readonly components: readonly PlanComponent[];
}

export interface PlanContinuousLayer {
  readonly behaviour: 'continuous';
  readonly placement: { readonly azimuth_deg: number; readonly elevation_deg: number };
  readonly gain_automation: { readonly base: number; readonly segments: AutomationSegment[] };
  readonly drift: {
    readonly depth_db: number;
    readonly period_s: number;
    readonly points: readonly { readonly k: number; readonly value: number }[];
  } | null;
  readonly segments: readonly PlanSegment[];
}

export interface PlanEvent extends PieceEvent {
  readonly phrases?: readonly {
    readonly k: number;
    readonly asset: string;
    readonly start_s: number;
    readonly end_s: number;
  }[];
}

export interface PlanIntermittentLayer {
  readonly behaviour: 'intermittent';
  readonly gain_automation: { readonly base: number; readonly segments: AutomationSegment[] };
  readonly events: readonly PlanEvent[];
}

export type PlanLayer =
  | PlanContinuousLayer
  | PlanIntermittentLayer
  | { readonly behaviour: ManifestLayer['behaviour']; readonly rendered: false };

/** `soundscape-plan/1`, without the slices' `rms_gain` (that needs the audio; ticket 04). */
export interface Plan {
  readonly format: typeof PLAN_FORMAT;
  readonly engine_decisions_version: number;
  readonly manifest_id: string;
  readonly revision: number;
  readonly seed: number;
  readonly sample_rate: number;
  readonly duration:
    | { readonly mode: 'endless'; readonly cycle_s: number }
    | { readonly mode: 'fixed'; readonly seconds: number };
  readonly window: { readonly from_s: number; readonly to_s: number };
  readonly constants: {
    readonly segment_s: number;
    readonly segment_xfade_s: number;
    readonly ref_rms: number;
  };
  readonly assets: Record<
    string,
    {
      readonly frames: number;
      readonly source_sample_rate: number;
      readonly segments: readonly AssetRegion[];
    }
  >;
  readonly layers: Record<string, PlanLayer>;
}

function planRegion(region: AssetRegion | null, sampleRate: number): PlanRegion | null {
  if (!region) return null;
  return {
    start_s: region.start_s,
    end_s: region.end_s,
    start_frame: Math.trunc(region.start_s * sampleRate),
    end_frame: Math.trunc(region.end_s * sampleRate),
  };
}

function planComponent(
  d: ManifestDecisions,
  layerId: string,
  i: number,
  c: SegmentComponent,
): PlanComponent {
  const { k, component, resolution, choice } = c;
  const out: Record<string, unknown> = { k, method: resolution.method };
  if (component) {
    out['gain_db'] = component.gain_db;
    if (component.band_hz) out['band_hz'] = component.band_hz;
  }
  if (resolution.method === 'procedural') {
    out['model'] = resolution.source.model;
  } else if (choice) {
    Object.assign(out, {
      asset: choice.asset.id,
      region: planRegion(choice.region, d.sampleRate),
      order: choice.order,
      offset_frames: choice.offset,
      contiguous_in: d.sequentialContiguous(layerId, i),
      contiguous_out: d.sequentialContiguous(layerId, i + 1),
    });
    if (choice.order === 'loop') out['loop_xfade_frames'] = choice.xfade;
  }
  return out as unknown as PlanComponent;
}

/** `_intermittent`: a layer's events in the window, each with the phrase every recording plays. */
function planIntermittent(
  d: ManifestDecisions,
  layer: ManifestLayer,
  events: readonly PieceEvent[],
): PlanIntermittentLayer {
  const recordings = (d.used.get(layer.id) ?? []).flatMap((u, k) =>
    u.resolution.method === 'recording' ? [[k, u.resolution] as const] : [],
  );
  const gain = d.automation.get(layer.id)?.gain_db as Automation;
  return {
    behaviour: 'intermittent',
    gain_automation: { base: gain.base, segments: gain.segments.map((s) => [...s]) },
    events: events.map((e) =>
      recordings.length
        ? {
            ...e,
            phrases: recordings.map(([k, resolution]) => {
              const [asset, sg] = d.phraseFor(layer.id, resolution, e);
              return { k, asset: asset.id, start_s: sg.start_s, end_s: sg.end_s };
            }),
          }
        : { ...e },
    ),
  };
}

function planContinuous(
  d: ManifestDecisions,
  layer: ManifestLayer,
  fromS: number,
  toS: number,
): PlanContinuousLayer {
  const { azimuthDeg, elevationDeg } = d.placement(layer.id);
  const gain = d.automation.get(layer.id)?.gain_db as Automation;
  const depth = layer.continuity?.gain_drift_db;
  let drift: PlanContinuousLayer['drift'] = null;
  if (depth) {
    const period = d.driftPeriod(layer.id);
    const k0 = Math.floor(fromS / period);
    const k1 = Math.floor(toS / period) + 1;
    const points = [];
    for (let k = k0; k <= k1; k += 1) points.push({ k, value: d.driftPoint(layer.id, k) });
    drift = { depth_db: depth, period_s: period, points };
  }
  return {
    behaviour: 'continuous',
    placement: { azimuth_deg: azimuthDeg, elevation_deg: elevationDeg },
    gain_automation: { base: gain.base, segments: gain.segments.map((s) => [...s]) },
    drift,
    segments: segmentRange(fromS, toS).map((i) => ({
      index: i,
      start_s: i * SEGMENT_S,
      components: d.segmentPlan(layer.id, i).map((c) => planComponent(d, layer.id, i, c)),
    })),
  };
}

/**
 * `plan(manifest, from_s, to_s, seed, sample_rate)`: every decision for [fromS, toS). Pass
 * `seed` to override the manifest's.
 */
export function plan(
  manifest: Manifest,
  catalogue: readonly CatalogueAsset[],
  fromS: number,
  toS: number,
  options: { readonly seed?: number; readonly sampleRate?: number } = {},
): Plan {
  const m = options.seed === undefined ? manifest : { ...manifest, seed: options.seed };
  const d = new ManifestDecisions(m, catalogue, options.sampleRate);
  const events = d.eventsBetween(fromS, toS);
  const layers: Record<string, PlanLayer> = {};
  const usedAssets = new Map<string, CatalogueAsset>();
  for (const layer of m.layers) {
    const used = d.used.get(layer.id) ?? [];
    if (!used.length) {
      layers[layer.id] = { behaviour: layer.behaviour, rendered: false };
      continue;
    }
    for (const u of used) for (const a of u.resolution.assets) usedAssets.set(a.id, a);
    layers[layer.id] =
      layer.behaviour === 'continuous'
        ? planContinuous(d, layer, fromS, toS)
        : planIntermittent(d, layer, events.get(layer.id) ?? []);
  }
  const assets: Plan['assets'] = {};
  for (const [id, a] of [...usedAssets].sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0))) {
    assets[id] = {
      frames: assetFrames(a),
      source_sample_rate: a.technical.sample_rate,
      segments: (a.segments ?? []).map((s) => ({ start_s: s.start_s, end_s: s.end_s })),
    };
  }
  const dur = m.duration;
  return {
    format: PLAN_FORMAT,
    engine_decisions_version: ENGINE_DECISIONS_VERSION,
    manifest_id: m.id,
    revision: m.provenance.revision,
    seed: m.seed,
    sample_rate: d.sampleRate,
    duration:
      dur.mode === 'endless'
        ? { mode: 'endless', cycle_s: dur.cycle_seconds }
        : { mode: 'fixed', seconds: d.span },
    window: { from_s: fromS, to_s: toS },
    constants: { segment_s: SEGMENT_S, segment_xfade_s: SEGMENT_XFADE_S, ref_rms: REF_RMS },
    assets,
    layers,
  };
}
