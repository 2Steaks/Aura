/**
 * The manifest player (ADR 0027, manifest-player ticket 04): a soundscape-skills piece performed
 * live from its manifest, by the decisions `plan.ts` ports from the Python engine, so it plays
 * as the owner signed it off, never loops and keeps every layer under its own control. A bus
 * beside the recorded lanes and Nature, summed in after the space stage (recordings carry their
 * own room):
 *
 *   per segment: recording slice → envelope (× the slice's RMS gain) ─┐
 *   … per layer, two segments overlapping at each join …              ├→ high-/low-pass
 *     → automation + drift → listener level → wind-down by role ─┐
 *   … per layer …                                                 ├→ master filters and tilt
 *     → run gain (fades, the piece's level) → output
 *
 * Time is the piece's absolute timeline, as in the Python engine: segment i covers
 * [60 i, 60 i + 70) s, and the gain curve and drift are functions of that time. A run maps it
 * to the context clock from a starting position: a seeded random point within a day the first
 * time, then where the last run stopped. Each start, stop and change of piece is a run of its
 * own, fading in or out as a whole, so a stop's tail never cuts into the next start.
 *
 * As the Python engine does: each slice is brought to `REF_RMS` (a sequential take by one gain
 * for the whole take), joins are eased equal-power crossfades, squared where a sequential take
 * continues on identical audio, and filters are its second-order Butterworths. The RMS is
 * measured on the decoded buffer, the one value computed from audio; every position comes from
 * the plan in frames at the manifest's rate.
 *
 * Plays what the first version supports (spec, "First version scope"): continuous layers of
 * recordings in random or sequential order. The import refuses the rest; anything else that
 * reaches the player is left silent and named in its state.
 */
import { afterAudioTime } from '../audio-clock.ts';
import { CONTROL_TICK_SECONDS, type ControlClock } from '../clock/control-clock.ts';
import { levelToGain, smoothGainTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import { butterworth, type IirCoefficients, lowpassFor, tilt } from './filters.ts';
import {
  type CatalogueAsset,
  type Manifest,
  ManifestDecisions,
  type ManifestLayer,
  REF_RMS,
  SEGMENT_S,
  SEGMENT_XFADE_S,
  type SegmentComponent,
  segmentRange,
} from './plan.ts';

/** A piece as the import hands it over (ticket 05): its manifest and the catalogue entries. */
export interface Piece {
  /** The manifest's id. */
  readonly id: string;
  readonly manifest: Manifest;
  /** The entries its sources pin, in catalogue order, each with `frames` at the manifest's rate. */
  readonly catalogue: readonly CatalogueAsset[];
  /**
   * The Python player's loudness calibration (`stream.calibrate`), dB: the constant gain that
   * put the piece at its own loudness target when it was signed off. Default 0.
   */
  readonly calibrationDb?: number;
  /** The piece's level in its Soundscape on top of that (levelling, ticket 07), dB. Default 0. */
  readonly gainDb?: number;
  /**
   * The encoded recordings (the import's `files.json`): each holds frames `start_frame` to
   * `end_frame` of its asset, at the manifest's rate. Absent: each holds its whole asset.
   */
  readonly files?: readonly PieceFile[];
  /** Credit lines its recordings' licences ask for (Settings → Credits). */
  readonly credits?: readonly string[];
}

/** One encoded recording of a piece, as the import writes it (ticket 05). */
export interface PieceFile {
  readonly asset: string;
  /** Relative to the app's base URL, e.g. `pieces/<id>/<asset>-<hash8>.mp3`. */
  readonly url: string;
  readonly start_frame: number;
  readonly end_frame: number;
  /**
   * The MP3 encoder's and decoder's delay, frames at the manifest's rate: a decoder that ignores
   * the gapless header (Chrome's) puts this much before the recording. Absent: none.
   */
  readonly encoder_delay_frames?: number;
  readonly bytes: number;
  readonly sha256: string;
}

/** Decoded recordings, by catalogue asset id. */
export type PieceBank = ReadonlyMap<string, AudioBuffer>;

/** The listener's control of one manifest layer. */
export interface PieceLayerSetting {
  /** 0–1 through the level taper; 1 is the layer as designed. */
  readonly level: number;
  readonly muted: boolean;
}

export interface PieceLayerState extends PieceLayerSetting {
  readonly id: string;
  readonly role: string;
  /** Segments scheduled so far in this run. */
  readonly segments: number;
  /** Why some or all of the layer stays silent, if it does. */
  readonly unsupported: string | null;
}

export interface PieceState {
  /** The piece's id, or null when the Soundscape has none. */
  readonly id: string | null;
  /** Where the piece is on its own timeline, seconds, while a run plays; null otherwise. */
  readonly position: number | null;
  /** Whether every recording the piece plays has been decoded and handed in. */
  readonly hasBank: boolean;
  readonly layers: readonly PieceLayerState[];
}

export interface ManifestPlayer {
  readonly output: AudioNode;
  /** The playing Soundscape's piece, or null; a change while playing cross-fades over `seconds`. */
  setPiece(piece: Piece | null, seconds: number): void;
  setBank(bank: PieceBank): void;
  /** A layer's level and mute, gliding over `seconds` (default a short glide). */
  setLayer(layerId: string, setting: Partial<PieceLayerSetting>, seconds?: number): void;
  /** The sleep timer's wind-down, 0–1: events and textures recede before the bed. */
  setWindDown(progress: number): void;
  /**
   * Play: from `position` on the piece's timeline (seconds) when given (comparison renders),
   * else where the last run stopped, else a seeded point within a day.
   */
  start(position?: number): void;
  stop(fadeSeconds: number): void;
  dispose(fadeSeconds: number): void;
  state(): PieceState;
}

/** A piece starts at a seeded random point within this much of its timeline, seconds. */
export const PIECE_START_RANGE_S = 86_400;
/** A run fades in over this (the master bus's gate opens in milliseconds). */
export const PIECE_FADE_IN_SECONDS = 3;
/**
 * The wind-down's extra cut by layer role at its end, dB, on top of the engine's own fall:
 * events go first, then textures, and the bed carries on longest (ADR 0017's order).
 */
export const ROLE_WIND_DOWN_DB: Readonly<Record<string, number>> = { event: -24, texture: -12 };
/** A layer's level glides over this unless told otherwise. */
const LAYER_GLIDE_SECONDS = 0.3;
/** Scheduled at least this far ahead: two ticks, plus one for a late tick. */
const HORIZON_SECONDS = 2 * CONTROL_TICK_SECONDS + 1;
/** A run starts this long after it is made. */
const START_DELAY_SECONDS = 0.1;
/** A segment that has to start partway (its recording arrived late) fades in over this. */
const LATE_ENTRY_SECONDS = 1;
/** The gain curve and drift are scheduled as ramps between points this far apart. */
const AUTOMATION_STEP_SECONDS = 0.25;
/** Points per fade curve (10 s): far finer than the ear can follow. */
const FADE_POINTS = 512;

const DEFAULT_SETTING: PieceLayerSetting = { level: 1, muted: false };

/** `_equal_power`: an eased phase, so a fade starts and ends with zero slope. */
function equalPower(u: number, rising: boolean): number {
  const phase = ((Math.PI / 2) * (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, u))))) / 2;
  return rising ? Math.sin(phase) : Math.cos(phase);
}

/** A slice's envelope at `t` seconds into its segment (Python's `env` in `_continuous`). */
function envelope(
  t: number,
  fadeIn: 'none' | 'equal-power' | 'squared',
  fadeOut: 'equal-power' | 'squared',
): number {
  let value = 1;
  if (fadeIn !== 'none' && t < SEGMENT_XFADE_S) {
    value *= equalPower(t / SEGMENT_XFADE_S, true) ** (fadeIn === 'squared' ? 2 : 1);
  }
  if (t >= SEGMENT_S) {
    value *=
      equalPower((t - SEGMENT_S) / SEGMENT_XFADE_S, false) ** (fadeOut === 'squared' ? 2 : 1);
  }
  return value;
}

function iir(context: BaseAudioContext, { feedforward, feedback }: IirCoefficients): AudioNode {
  return new IIRFilterNode(context, { feedforward, feedback });
}

/** Chain `nodes` in order from `input`; returns the last node. */
function chain(input: AudioNode, nodes: readonly AudioNode[]): AudioNode {
  return nodes.reduce<AudioNode>((from, node) => from.connect(node), input);
}

/** RMS of `count` frames from `start` (both channels, as numpy's mean over a stereo slice). */
function rms(buffer: AudioBuffer, start: number, count: number): number {
  const from = Math.max(0, Math.min(buffer.length, start));
  const to = Math.max(from, Math.min(buffer.length, start + count));
  const channels = Math.min(2, buffer.numberOfChannels);
  let sum = 0;
  for (let c = 0; c < channels; c += 1) {
    const data = buffer.getChannelData(c);
    for (let i = from; i < to; i += 1) {
      const x = data[i] as number;
      sum += x * x;
    }
  }
  const n = (to - from) * channels;
  return n > 0 ? Math.sqrt(sum / n) : 0;
}

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly endsAt: number;
}

interface RunLayer {
  readonly layer: ManifestLayer;
  readonly input: GainNode;
  readonly automation: GainNode;
  readonly control: GainNode;
  readonly role: GainNode;
  readonly scheduled: Set<number>;
  readonly driftPeriod: number | null;
  readonly driftPoints: Map<number, number>;
  automatedUntil: number;
  segments: number;
}

interface Run {
  readonly originContext: number;
  readonly originPiece: number;
  readonly gain: GainNode;
  readonly nodes: AudioNode[];
  readonly layers: Map<string, RunLayer>;
  voices: Voice[];
  ending: boolean;
}

export function createManifestPlayer(
  context: BaseAudioContext,
  random: RandomSource,
  clock: ControlClock,
): ManifestPlayer {
  const output = new GainNode(context);
  let piece: Piece | null = null;
  let decisions: ManifestDecisions | null = null;
  let bank: PieceBank = new Map();
  let settings = new Map<string, PieceLayerSetting>();
  let run: Run | null = null;
  /** Where the next run starts on the piece's timeline; null: a fresh random point. */
  let resumeAt: number | null = null;
  let windDown = 0;
  let playing = false;
  let disposed = false;
  /** RMS gains by asset and slice (sequential takes: by asset), measured once. */
  const gains = new Map<string, number>();

  const settingOf = (id: string) => settings.get(id) ?? DEFAULT_SETTING;
  const controlGain = ({ level, muted }: PieceLayerSetting) =>
    muted ? 0 : levelToGain(Math.min(1, Math.max(0, level)));
  const roleGain = (role: string) => 10 ** (((ROLE_WIND_DOWN_DB[role] ?? 0) * windDown) / 20);
  const pieceTime = (r: Run, at: number) => r.originPiece + (at - r.originContext);

  /** Why a layer, or part of it, can't play in this version (null: it all plays). */
  function unsupported(layer: ManifestLayer): string | null {
    if (layer.behaviour !== 'continuous') return 'event layers (manifest-player ticket 10)';
    const used = decisions?.used.get(layer.id) ?? [];
    if (!used.length) return 'no source resolves';
    if (used.some((u) => u.resolution.method !== 'recording')) return 'procedural sources';
    if (used.some((u) => u.component?.band_hz)) return 'band-limited components';
    const n = decisions?.segmentLength() ?? 0;
    const short = used.some((u) =>
      u.resolution.assets.some((a) =>
        (a.segments?.length ? a.segments : [null]).every(
          (r) => (decisions?.regionFrames(a, r) ?? 0) < n,
        ),
      ),
    );
    if (short) return 'takes shorter than a segment (looped)';
    return null;
  }

  /**
   * Seconds into the asset where its decoded buffer's audio begins: the trimmed file's start,
   * less the encoder delay when the decoder left it in (the buffer is longer than the file's
   * frames by at least that delay; a decoder that honours the gapless header gives the frames).
   */
  const fileStartSeconds = (assetId: string, buffer: AudioBuffer) => {
    const file = piece?.files?.find((each) => each.asset === assetId);
    if (!file) return 0;
    const rate = decisions?.sampleRate ?? buffer.sampleRate;
    const delay = file.encoder_delay_frames ?? 0;
    const frames = file.end_frame - file.start_frame;
    const expected = (frames / rate) * buffer.sampleRate;
    const delayed = delay > 0 && buffer.length >= expected + (delay / rate) * buffer.sampleRate - 1;
    return (file.start_frame - (delayed ? delay : 0)) / rate;
  };

  function sliceGain(component: SegmentComponent, buffer: AudioBuffer): number {
    const choice = component.choice;
    if (!choice) return 0;
    const rate = buffer.sampleRate;
    const region = choice.region;
    const shift = Math.round(fileStartSeconds(choice.asset.id, buffer) * rate);
    const regionStart = (region ? Math.trunc(region.start_s * rate) : 0) - shift;
    const whole =
      choice.asset.frames === null
        ? buffer.length
        : Math.round((choice.asset.frames / (decisions?.sampleRate ?? rate)) * rate) - shift;
    const regionEnd = region ? Math.trunc(region.end_s * rate) - shift : whole;
    if (choice.order === 'sequential') {
      const key = choice.asset.id;
      let take = gains.get(key);
      if (take === undefined) {
        take = REF_RMS / Math.max(1e-9, rms(buffer, regionStart, regionEnd - regionStart));
        gains.set(key, take);
      }
      return take;
    }
    const key = `${choice.asset.id}:${choice.offset}`;
    let gain = gains.get(key);
    if (gain === undefined) {
      const start =
        regionStart + Math.round((choice.offset / (decisions?.sampleRate ?? rate)) * rate);
      const count = Math.round((SEGMENT_S + SEGMENT_XFADE_S) * rate);
      gain = REF_RMS / Math.max(1e-9, rms(buffer, start, Math.min(count, regionEnd - start)));
      gains.set(key, gain);
    }
    return gain;
  }

  /** Schedule segment `i` of a layer: every component's slice with its envelope. */
  function scheduleSegment(r: Run, rl: RunLayer, i: number, now: number): boolean {
    if (!decisions) return false;
    const lid = rl.layer.id;
    const plan = decisions.segmentPlan(lid, i);
    const playable = plan.filter((c) => c.choice);
    if (playable.some((c) => !bank.has((c.choice as NonNullable<typeof c.choice>).asset.id))) {
      return false; // silent until its recordings arrive
    }
    const segmentAt = r.originContext + (i * SEGMENT_S - r.originPiece);
    // The run's first segments start where the run does (its fade-in covers them); a later one
    // that is already under way starts now, with a short fade of its own.
    const earliest = Math.max(r.originContext, now + 0.05);
    const startAt = Math.max(segmentAt, earliest);
    const into = startAt - segmentAt;
    const length = SEGMENT_S + SEGMENT_XFADE_S;
    if (into >= length) return true;
    const late = startAt > r.originContext + 1e-6 && into > 0;
    const fadeIn =
      i === 0 ? 'none' : decisions.sequentialContiguous(lid, i) ? 'squared' : 'equal-power';
    const fadeOut = decisions.sequentialContiguous(lid, i + 1) ? 'squared' : 'equal-power';
    const rate = decisions.sampleRate;
    for (const c of playable) {
      const choice = c.choice as NonNullable<typeof c.choice>;
      const buffer = bank.get(choice.asset.id) as AudioBuffer;
      const regionStart = choice.region ? Math.trunc(choice.region.start_s * rate) : 0;
      const offset =
        (regionStart + choice.offset) / rate - fileStartSeconds(choice.asset.id, buffer) + into;
      const gain = sliceGain(c, buffer) * 10 ** ((c.component?.gain_db ?? 0) / 20);
      const source = new AudioBufferSourceNode(context, { buffer });
      const env = new GainNode(context, { gain: 0 });
      const nodes: AudioNode[] = [source, env];
      source.connect(env);
      let tail: AudioNode = env;
      if (late) {
        const entry = new GainNode(context, { gain: 0 });
        entry.gain.setValueAtTime(0, startAt);
        entry.gain.linearRampToValueAtTime(1, startAt + LATE_ENTRY_SECONDS);
        tail = env.connect(entry);
        nodes.push(entry);
      }
      tail.connect(rl.input);
      const at = (t: number) => segmentAt + t;
      const curve = (from: number, to: number) =>
        Float32Array.from(
          { length: FADE_POINTS },
          (_, k) => gain * envelope(from + ((to - from) * k) / (FADE_POINTS - 1), fadeIn, fadeOut),
        );
      // A curve may not share its start with another event, so each stretch is either a curve
      // or one value: the fade-in (or the level), then the fade-out.
      if (fadeIn !== 'none' && into < SEGMENT_XFADE_S) {
        env.gain.setValueCurveAtTime(curve(into, SEGMENT_XFADE_S), startAt, SEGMENT_XFADE_S - into);
      } else if (into < SEGMENT_S) {
        env.gain.setValueAtTime(gain * envelope(into, fadeIn, fadeOut), startAt);
      }
      const outFrom = Math.max(into, SEGMENT_S);
      env.gain.setValueCurveAtTime(curve(outFrom, length), at(outFrom), length - outFrom);
      source.start(startAt, offset, length - into);
      const endsAt = at(length);
      const voice: Voice = { source, endsAt };
      r.voices.push(voice);
      source.onended = () => {
        for (const node of nodes) node.disconnect();
        r.voices = r.voices.filter((each) => each !== voice);
      };
    }
    rl.segments += 1;
    return true;
  }

  /** The layer's gain in dB at piece time `t`: its automation plus drift. */
  function layerGainDb(rl: RunLayer, t: number): number {
    if (!decisions) return 0;
    const lid = rl.layer.id;
    let db = decisions.gainDb(lid, t);
    const depth = rl.layer.continuity?.gain_drift_db;
    if (depth && rl.driftPeriod) {
      const x = t / rl.driftPeriod;
      const k = Math.floor(x);
      const point = (j: number) => {
        let v = rl.driftPoints.get(j);
        if (v === undefined) {
          v = decisions?.driftPoint(lid, j) ?? 0;
          rl.driftPoints.set(j, v);
          if (rl.driftPoints.size > 16)
            rl.driftPoints.delete(rl.driftPoints.keys().next().value as number);
        }
        return v;
      };
      const f = 0.5 - 0.5 * Math.cos(Math.PI * (x - k));
      db += (depth / 2) * (point(k) * (1 - f) + point(k + 1) * f);
    }
    return db;
  }

  function fillRun(r: Run): void {
    if (r.ending) return;
    const now = context.currentTime;
    const until = now + HORIZON_SECONDS;
    for (const rl of r.layers.values()) {
      // the gain curve, as ramps on a fixed grid of the run's clock
      const param = rl.automation.gain;
      if (rl.automatedUntil < 0) {
        const t0 = Math.max(now, r.originContext);
        param.setValueAtTime(10 ** (layerGainDb(rl, pieceTime(r, t0)) / 20), t0);
        rl.automatedUntil = t0;
      }
      while (rl.automatedUntil < until) {
        rl.automatedUntil += AUTOMATION_STEP_SECONDS;
        const t = rl.automatedUntil;
        param.linearRampToValueAtTime(10 ** (layerGainDb(rl, pieceTime(r, t)) / 20), t);
      }
      const from = pieceTime(r, Math.max(now, r.originContext));
      for (const i of segmentRange(from, pieceTime(r, until))) {
        if (rl.scheduled.has(i)) continue;
        if (scheduleSegment(r, rl, i, now)) rl.scheduled.add(i);
      }
      for (const i of rl.scheduled)
        if (i < Math.floor(from / SEGMENT_S) - 2) rl.scheduled.delete(i);
    }
  }

  function fill(): void {
    if (!playing || disposed || !run) return;
    fillRun(run);
  }

  function makeRun(p: Piece, d: ManifestDecisions, fadeIn: number): Run {
    const originContext = context.currentTime + START_DELAY_SECONDS;
    const originPiece =
      resumeAt ?? Math.floor(random.fork(`start:${p.id}`).next() * PIECE_START_RANGE_S);
    const gain = new GainNode(context, { gain: 0 });
    const level = 10 ** (((p.calibrationDb ?? 0) + (p.gainDb ?? 0)) / 20);
    gain.gain.setValueAtTime(0, originContext);
    gain.gain.linearRampToValueAtTime(level, originContext + Math.max(0.05, fadeIn));
    const master = p.manifest.mix;
    const sr = context.sampleRate;
    const masterFilters = [
      ...(master.master?.highpass_hz !== undefined
        ? [iir(context, butterworth('highpass', master.master.highpass_hz, sr))]
        : []),
      ...(master.master?.lowpass_hz !== undefined
        ? [lowpassFor(master.master.lowpass_hz, sr)].flatMap((c) => (c ? [iir(context, c)] : []))
        : []),
      ...tilt(master.master?.spectral_tilt_db_per_octave ?? 0, sr).map((c) => iir(context, c)),
    ];
    const sum = new GainNode(context);
    chain(sum, masterFilters).connect(gain);
    gain.connect(output);
    const layers = new Map<string, RunLayer>();
    let previous: AudioNode | null = null;
    const nodes: AudioNode[] = [sum, ...masterFilters, gain];
    for (const layer of p.manifest.layers) {
      if (unsupported(layer)) continue;
      const input = new GainNode(context);
      const processing = layer.processing;
      const filters = [
        ...(processing?.highpass_hz !== undefined
          ? [iir(context, butterworth('highpass', processing.highpass_hz, sr))]
          : []),
        ...(processing?.lowpass_hz !== undefined
          ? [lowpassFor(processing.lowpass_hz, sr)].flatMap((c) => (c ? [iir(context, c)] : []))
          : []),
      ];
      const automation = new GainNode(context, { gain: 0 });
      const control = new GainNode(context, { gain: controlGain(settingOf(layer.id)) });
      const role = new GainNode(context, { gain: roleGain(layerRole(layer)) });
      chain(input, [...filters, automation, control, role]);
      // Layers meet two at a time, so the sum's order is fixed (see mix.ts).
      if (previous) {
        const join = new GainNode(context);
        previous.connect(join);
        role.connect(join);
        nodes.push(join);
        previous = join;
      } else {
        previous = role;
      }
      nodes.push(input, ...filters, automation, control, role);
      const drift = layer.continuity?.gain_drift_db ? d.driftPeriod(layer.id) : null;
      layers.set(layer.id, {
        layer,
        input,
        automation,
        control,
        role,
        scheduled: new Set(),
        driftPeriod: drift,
        driftPoints: new Map(),
        automatedUntil: -1,
        segments: 0,
      });
    }
    previous?.connect(sum);
    return { originContext, originPiece, gain, nodes, layers, voices: [], ending: false };
  }

  /** Fade a run out over `seconds` and release it; remember where it got to. */
  function endRun(r: Run, seconds: number, remember: boolean): void {
    if (r.ending) return;
    r.ending = true;
    const now = context.currentTime;
    const end = now + Math.max(0.02, seconds);
    if (remember) resumeAt = Math.max(0, pieceTime(r, end));
    r.gain.gain.cancelScheduledValues(now);
    r.gain.gain.setValueAtTime(r.gain.gain.value, now);
    r.gain.gain.linearRampToValueAtTime(0, end);
    for (const { source, endsAt } of r.voices) if (endsAt > end) source.stop(end);
    afterAudioTime(context, end - now + 0.05, () => {
      for (const node of r.nodes) node.disconnect();
    });
  }

  function begin(fadeIn: number): void {
    if (!piece || !decisions) return;
    run = makeRun(piece, decisions, fadeIn);
    fill();
  }

  clock.every(fill);

  return {
    output,
    setPiece(next, seconds) {
      if (disposed || (next?.id ?? null) === (piece?.id ?? null)) return;
      const glide = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
      if (run) endRun(run, glide, false);
      run = null;
      piece = next;
      decisions = next ? new ManifestDecisions(next.manifest, next.catalogue) : null;
      settings = new Map();
      resumeAt = null;
      gains.clear();
      if (playing) begin(Math.max(glide, PIECE_FADE_IN_SECONDS));
    },
    setBank(next) {
      if (disposed) return;
      bank = next;
      gains.clear();
      fill();
    },
    setLayer(layerId, setting, seconds = LAYER_GLIDE_SECONDS) {
      if (disposed || !piece?.manifest.layers.some((l) => l.id === layerId)) return;
      const level = setting.level;
      const merged: PieceLayerSetting = {
        level:
          level !== undefined && Number.isFinite(level)
            ? Math.min(1, Math.max(0, level))
            : settingOf(layerId).level,
        muted: setting.muted ?? settingOf(layerId).muted,
      };
      settings.set(layerId, merged);
      const rl = run?.layers.get(layerId);
      if (rl) smoothGainTo(rl.control.gain, controlGain(merged), context, playing ? seconds : 0);
    },
    setWindDown(progress) {
      if (disposed || !Number.isFinite(progress)) return;
      windDown = Math.min(1, Math.max(0, progress));
      if (!run) return;
      for (const rl of run.layers.values()) {
        rl.role.gain.setTargetAtTime(
          roleGain(layerRole(rl.layer)),
          context.currentTime,
          CONTROL_TICK_SECONDS / 3,
        );
      }
    },
    start(position) {
      if (disposed || playing) return;
      playing = true;
      if (position !== undefined && Number.isFinite(position)) resumeAt = Math.max(0, position);
      begin(PIECE_FADE_IN_SECONDS);
    },
    stop(fadeSeconds) {
      if (disposed || !playing) return;
      playing = false;
      if (run) endRun(run, fadeSeconds, true);
      run = null;
    },
    dispose(fadeSeconds) {
      if (disposed) return;
      if (run) endRun(run, fadeSeconds, false);
      run = null;
      playing = false;
      disposed = true;
      afterAudioTime(context, fadeSeconds + 0.1, () => output.disconnect());
    },
    state() {
      const needed = new Set<string>();
      for (const used of decisions?.used.values() ?? []) {
        for (const u of used) for (const a of u.resolution.assets) needed.add(a.id);
      }
      return {
        id: piece?.id ?? null,
        position: run && playing ? pieceTime(run, context.currentTime) : null,
        hasBank: needed.size > 0 && [...needed].every((id) => bank.has(id)),
        layers: (piece?.manifest.layers ?? []).map((layer) => ({
          id: layer.id,
          role: layerRole(layer),
          ...settingOf(layer.id),
          segments: run?.layers.get(layer.id)?.segments ?? 0,
          unsupported: unsupported(layer),
        })),
      };
    },
  };
}

/** A manifest layer's role (bed, texture, event, …); the schema requires one. */
function layerRole(layer: ManifestLayer): string {
  return layer.role ?? 'bed';
}
