/**
 * The manifest player (ADR 0027, manifest-player ticket 04): a aura-studio piece performed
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
import { butterworth, type IirCoefficients, lowpassFor, shelf, tilt } from './filters.ts';
import type { EventLayer, PieceEvent } from './timeline.ts';
import {
  type CatalogueAsset,
  type Manifest,
  ManifestDecisions,
  type AssetRegion,
  type ManifestLayer,
  type RecordingChoice,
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
   * The encoded recordings (the import's `files.json`), each in chunks the player decodes one
   * segment at a time. Absent: the recordings come whole, through `setBank` (tests).
   */
  readonly recordings?: readonly PieceRecording[];
  /** Every encoded file, flat: what the build precaches and the deploy uploads. */
  readonly files?: readonly PieceFile[];
  /** Credit lines its recordings' licences ask for (Settings → Credits). */
  readonly credits?: readonly string[];
  /** What each layer is called on its slider, by layer id; default the manifest's own name. */
  readonly labels?: Readonly<Record<string, string>>;
}

/** One recording of a piece as the import encodes it (ticket 05, ticket 12). */
export interface PieceRecording {
  readonly asset: string;
  /** The stretch of the asset it holds, frames at the manifest's rate. */
  readonly start_frame: number;
  readonly end_frame: number;
  /**
   * The MP3 encoder's and decoder's delay, frames at the manifest's rate: a decoder that ignores
   * the gapless header (Chrome's) puts this much before each chunk. Absent: none.
   */
  readonly encoder_delay_frames?: number;
  /** A sequential take's RMS as the Python engine measures it (one gain for the whole take). */
  readonly take_rms?: number;
  readonly chunks: readonly PieceChunk[];
}

/**
 * One encoded chunk: frames `start_frame` to `end_frame` of its asset, of which the core,
 * `core_start_frame` to `core_end_frame`, is what it contributes; the rest is overlap with its
 * neighbours, where joins are made away from the edges an encoder blurs.
 */
export interface PieceChunk {
  /** Relative to the app's base URL, e.g. `pieces/<id>/<asset>-<n>-<hash8>.mp3`. */
  readonly url: string;
  readonly start_frame: number;
  readonly end_frame: number;
  readonly core_start_frame: number;
  readonly core_end_frame: number;
  readonly bytes: number;
  readonly sha256: string;
}

/** An encoded file, for the precache and the upload. */
export interface PieceFile {
  readonly url: string;
  readonly bytes: number;
  readonly sha256: string;
}

/**
 * Fetches one encoded file's bytes (the app's job: the engine never fetches by itself,
 * architecture §2); the player decodes them.
 */
export type PieceFetch = (url: string) => Promise<ArrayBuffer>;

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
  /** What the listener sees it called. */
  readonly label: string;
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
  /** Whether the piece can get its recordings: a fetch for its chunks, or a bank holding them. */
  readonly hasBank: boolean;
  /** Decoded audio held now, and at most since the piece was chosen, bytes. */
  readonly decodedBytes: number;
  readonly peakDecodedBytes: number;
  readonly layers: readonly PieceLayerState[];
}

export interface ManifestPlayer {
  readonly output: AudioNode;
  /** The playing Soundscape's piece, or null; a change while playing cross-fades over `seconds`. */
  setPiece(piece: Piece | null, seconds: number): void;
  /** Whole decoded recordings by asset id, for a piece without chunks (tests). */
  setBank(bank: PieceBank): void;
  /** How to fetch a chunk's bytes; until there is one, a chunked piece is silent. */
  setFetch(fetch: PieceFetch | null): void;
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
/**
 * A segment's slice is prepared (its chunks fetched and decoded) this far ahead of its start, so
 * a slow decode on a phone still lands in time; until then only the playing slices are held.
 */
const PREPARE_AHEAD_SECONDS = 20;
/** Chunks join with a crossfade this long, inside their overlap. */
const CHUNK_JOIN_SECONDS = 0.005;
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

/** One component's slice, ready to play: a buffer, where in it the slice starts, its gain. */
interface Slice {
  readonly component: SegmentComponent;
  readonly buffer: AudioBuffer;
  readonly offsetSeconds: number;
  readonly gain: number;
  /** Decoded bytes this slice holds of its own (0 for a bank's whole recording). */
  readonly bytes: number;
}

interface RunLayer {
  readonly layer: ManifestLayer;
  readonly input: GainNode;
  readonly automation: GainNode;
  readonly control: GainNode;
  readonly role: GainNode;
  readonly scheduled: Set<number>;
  readonly preparing: Set<number>;
  /** Event layers: events scheduled or being prepared, by seed and onset. */
  readonly events: Set<string>;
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
  /** Slices still being prepared: an offline tick waits for every one of them. */
  readonly pending: Set<Promise<unknown>>;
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
  let fetchBytes: PieceFetch | null = null;
  let decodedBytes = 0;
  let peakDecodedBytes = 0;
  const failed = new Set<string>();
  let settings = new Map<string, PieceLayerSetting>();
  let run: Run | null = null;
  /** Where the next run starts on the piece's timeline; null: a fresh random point. */
  let resumeAt: number | null = null;
  let windDown = 0;
  let playing = false;
  let disposed = false;
  /** RMS gains of whole-bank takes (sequential order: by asset), measured once. */
  const gains = new Map<string, number>();
  const hold = (bytes: number) => {
    decodedBytes += bytes;
    peakDecodedBytes = Math.max(peakDecodedBytes, decodedBytes);
  };

  const settingOf = (id: string) => settings.get(id) ?? DEFAULT_SETTING;
  const controlGain = ({ level, muted }: PieceLayerSetting) =>
    muted ? 0 : levelToGain(Math.min(1, Math.max(0, level)));
  const roleGain = (role: string) => 10 ** (((ROLE_WIND_DOWN_DB[role] ?? 0) * windDown) / 20);
  const pieceTime = (r: Run, at: number) => r.originPiece + (at - r.originContext);

  /** Why a layer, or part of it, can't play in this version (null: it all plays). */
  function unsupported(layer: ManifestLayer): string | null {
    const used = decisions?.used.get(layer.id) ?? [];
    if (!used.length) return 'no source resolves';
    if (used.some((u) => u.resolution.method !== 'recording')) return 'procedural sources';
    if (used.some((u) => u.component?.band_hz)) return 'band-limited components';
    if (layer.behaviour !== 'continuous') return null;
    const n = decisions?.segmentLength() ?? 0;
    // As `recordingChoice`: a region shorter than a segment is passed over, and when no region
    // fits the whole take is used. Only a take with neither is looped, and the player can't loop.
    const short = used.some((u) =>
      u.resolution.assets.some((a) => {
        const regions: readonly (AssetRegion | null)[] = a.segments?.length ? a.segments : [null];
        const fits = regions.some((r) => (decisions?.regionFrames(a, r) ?? 0) >= n);
        return !fits && (decisions?.regionFrames(a, null) ?? 0) < n;
      }),
    );
    if (short) return 'takes shorter than a segment (looped)';
    return null;
  }

  /** A whole-bank recording's slice gain (tests): the engine's `_recording_slice` RMS. */
  function bankGain(choice: RecordingChoice, buffer: AudioBuffer, offsetSeconds: number): number {
    const rate = buffer.sampleRate;
    const region = choice.region;
    const regionStart = region ? Math.trunc(region.start_s * rate) : 0;
    const regionEnd = region ? Math.trunc(region.end_s * rate) : buffer.length;
    if (choice.order === 'sequential') {
      let take = gains.get(choice.asset.id);
      if (take === undefined) {
        take = REF_RMS / Math.max(1e-9, rms(buffer, regionStart, regionEnd - regionStart));
        gains.set(choice.asset.id, take);
      }
      return take;
    }
    const start = Math.round(offsetSeconds * rate);
    const count = Math.round((SEGMENT_S + SEGMENT_XFADE_S) * rate);
    return REF_RMS / Math.max(1e-9, rms(buffer, start, Math.min(count, regionEnd - start)));
  }

  /**
   * A slice of `n` frames (manifest rate) of a recording from absolute frame `from`, decoded from
   * just the chunks it needs into a buffer of its own at the context's rate. Each chunk gives its
   * core; neighbours meet in a 5 ms crossfade inside their overlap. A chunk the decoder left the
   * encoder's delay in (it is longer than its frames by that much) is read past it.
   */
  async function assemble(rec: PieceRecording, from: number, n: number, fetch: PieceFetch) {
    const mr = decisions?.sampleRate ?? context.sampleRate;
    const cr = context.sampleRate;
    const length = Math.round((n / mr) * cr);
    const needed = rec.chunks.filter(
      (ch) => ch.core_start_frame < from + n && ch.core_end_frame > from,
    );
    const out = context.createBuffer(2, length, cr);
    const half = Math.round(CHUNK_JOIN_SECONDS * cr) / 2;
    const at = (frame: number) =>
      Math.min(length, Math.max(0, Math.ceil(((frame - from) / mr) * cr)));
    // One chunk decoded at a time, and only the last kept (for the join with the next), so a
    // slice never needs more than two chunks' decoded audio beside itself.
    let previous: { buffer: AudioBuffer; shift: number; end: number } | null = null;
    for (const ch of needed) {
      const buffer = await context.decodeAudioData(await fetch(ch.url));
      const delay = rec.encoder_delay_frames ?? 0;
      const expected = ((ch.end_frame - ch.start_frame) / mr) * cr;
      const delayed = delay > 0 && buffer.length >= expected + (delay / mr) * cr - 1;
      const part = {
        buffer,
        shift: Math.round(((from - ch.start_frame + (delayed ? delay : 0)) / mr) * cr),
        begin: at(ch.core_start_frame),
        end: at(ch.core_end_frame),
      };
      for (let c = 0; c < 2; c += 1) {
        const data = out.getChannelData(c);
        const channel = (b: AudioBuffer) => b.getChannelData(Math.min(c, b.numberOfChannels - 1));
        const src = channel(buffer);
        const lo = Math.max(part.begin, -part.shift);
        const hi = Math.min(part.end, src.length - part.shift);
        if (hi > lo) data.set(src.subarray(lo + part.shift, hi + part.shift), lo);
        if (previous) {
          const left = channel(previous.buffer);
          const join = previous.end;
          const first = Math.max(0, Math.floor(join - half));
          const last = Math.min(length, Math.ceil(join + half));
          for (let j = first; j < last; j += 1) {
            const w = (j - (join - half)) / (2 * half);
            data[j] = (left[j + previous.shift] ?? 0) * (1 - w) + (src[j + part.shift] ?? 0) * w;
          }
        }
      }
      previous = { buffer, shift: part.shift, end: part.end };
    }
    return out;
  }

  /**
   * Preparations run one at a time, across layers: segments of every layer start on the same
   * grid, and decoding them together would hold all their chunks at once.
   */
  let queue: Promise<unknown> = Promise.resolve();
  function inTurn<T>(job: () => Promise<T>): Promise<T> {
    const next = queue.then(job, job);
    queue = next.catch(() => undefined);
    return next;
  }

  /** Everything segment `i` of a layer plays, ready; null when its recordings aren't to hand. */
  async function prepare(rl: RunLayer, i: number): Promise<Slice[] | null> {
    if (!decisions) return null;
    const rate = decisions.sampleRate;
    const n = decisions.segmentLength();
    const plan = decisions.segmentPlan(rl.layer.id, i).filter((c) => c.choice);
    const fetch = fetchBytes;
    const slices: Slice[] = [];
    for (const component of plan) {
      const choice = component.choice as RecordingChoice;
      const level = 10 ** ((component.component?.gain_db ?? 0) / 20);
      const regionStart = choice.region ? Math.trunc(choice.region.start_s * rate) : 0;
      const rec = piece?.recordings?.find((each) => each.asset === choice.asset.id);
      if (rec && fetch) {
        const buffer = await assemble(rec, regionStart + choice.offset, n, fetch);
        const gain =
          choice.order === 'sequential' && rec.take_rms
            ? REF_RMS / Math.max(1e-9, rec.take_rms)
            : REF_RMS / Math.max(1e-9, rms(buffer, 0, buffer.length));
        const bytes = buffer.length * buffer.numberOfChannels * 4;
        hold(bytes);
        slices.push({ component, buffer, offsetSeconds: 0, gain: gain * level, bytes });
        continue;
      }
      const whole = rec ? undefined : bank.get(choice.asset.id);
      if (!whole) {
        for (const slice of slices) hold(-slice.bytes);
        return null;
      }
      const offsetSeconds = (regionStart + choice.offset) / rate;
      const gain = bankGain(choice, whole, offsetSeconds) * level;
      slices.push({ component, buffer: whole, offsetSeconds, gain, bytes: 0 });
    }
    return slices;
  }

  /** Schedule segment `i` of a layer: every component's slice with its envelope. */
  function scheduleSegment(r: Run, rl: RunLayer, i: number, slices: readonly Slice[]): void {
    if (!decisions) return;
    const lid = rl.layer.id;
    const now = context.currentTime;
    const segmentAt = r.originContext + (i * SEGMENT_S - r.originPiece);
    // The run's first segments start where the run does (its fade-in covers them); a later one
    // that is already under way starts now, with a short fade of its own.
    const earliest = Math.max(r.originContext, now + 0.05);
    const startAt = Math.max(segmentAt, earliest);
    const into = startAt - segmentAt;
    const length = SEGMENT_S + SEGMENT_XFADE_S;
    if (into >= length) {
      for (const slice of slices) hold(-slice.bytes);
      return;
    }
    const late = startAt > r.originContext + 1e-6 && into > 0;
    const fadeIn =
      i === 0 ? 'none' : decisions.sequentialContiguous(lid, i) ? 'squared' : 'equal-power';
    const fadeOut = decisions.sequentialContiguous(lid, i + 1) ? 'squared' : 'equal-power';
    for (const { buffer, offsetSeconds, gain, bytes } of slices) {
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
      source.start(startAt, offsetSeconds + into, length - into);
      const endsAt = at(length);
      const voice: Voice = { source, endsAt };
      r.voices.push(voice);
      // the slice's decoded audio goes with its source once played
      source.onended = () => {
        for (const node of nodes) node.disconnect();
        r.voices = r.voices.filter((each) => each !== voice);
        hold(-bytes);
      };
    }
    rl.segments += 1;
  }

  /** Phrases cut and normalised, by asset and stretch, kept for the next events that use them. */
  const phrases = new Map<string, Promise<AudioBuffer>>();
  const phraseBytes = new Map<string, number>();
  const PHRASE_CACHE = 24;

  /**
   * `_cut_phrase`: a phrase of a recording, mono (the channels' mean), with 8 ms sin² edges so a
   * cut never clicks, normalised to a peak of 1 (the event's level is its peak).
   */
  function phrase(asset: CatalogueAsset, region: AssetRegion): Promise<AudioBuffer> | null {
    const key = `${asset.id}:${region.start_s}:${region.end_s}`;
    const known = phrases.get(key);
    if (known) {
      phrases.delete(key);
      phrases.set(key, known);
      return known;
    }
    const mr = decisions?.sampleRate ?? context.sampleRate;
    const cr = context.sampleRate;
    const start = Math.trunc(region.start_s * mr);
    const end = Math.trunc(region.end_s * mr);
    const rec = piece?.recordings?.find((each) => each.asset === asset.id);
    const fetch = fetchBytes;
    const whole = rec ? undefined : bank.get(asset.id);
    if (!(rec && fetch) && !whole) return null;
    const made = (async () => {
      let stereo: AudioBuffer;
      if (rec && fetch) stereo = await assemble(rec, start, end - start, fetch);
      else {
        const source = whole as AudioBuffer;
        const from = Math.round((start / mr) * cr);
        const to = Math.min(source.length, Math.round((end / mr) * cr));
        stereo = context.createBuffer(2, Math.max(1, to - from), cr);
        for (let c = 0; c < 2; c += 1) {
          const data = source.getChannelData(Math.min(c, source.numberOfChannels - 1));
          stereo.getChannelData(c).set(data.subarray(from, to));
        }
      }
      const mono = context.createBuffer(1, stereo.length, cr);
      const out = mono.getChannelData(0);
      const left = stereo.getChannelData(0);
      const right = stereo.getChannelData(Math.min(1, stereo.numberOfChannels - 1));
      for (let i = 0; i < out.length; i += 1)
        out[i] = ((left[i] as number) + (right[i] as number)) / 2;
      const f = Math.min(Math.floor(out.length / 4), Math.trunc(0.008 * cr));
      for (let i = 0; i < f; i += 1) {
        const ramp = Math.sin((Math.PI / 2) * (f > 1 ? i / (f - 1) : 0)) ** 2;
        out[i] = (out[i] as number) * ramp;
        out[out.length - 1 - i] = (out[out.length - 1 - i] as number) * ramp;
      }
      let peak = 0;
      for (const x of out) peak = Math.max(peak, Math.abs(x));
      if (peak > 0) for (let i = 0; i < out.length; i += 1) out[i] = (out[i] as number) / peak;
      return mono;
    })();
    phrases.set(key, made);
    void made.then(
      (buffer) => {
        const bytes = buffer.length * 4;
        if (phrases.get(key) === made) {
          phraseBytes.set(key, bytes);
          hold(bytes);
        }
      },
      () => phrases.delete(key),
    );
    while (phrases.size > PHRASE_CACHE) {
      const oldest = phrases.keys().next().value as string;
      phrases.delete(oldest);
      hold(-(phraseBytes.get(oldest) ?? 0));
      phraseBytes.delete(oldest);
    }
    return made;
  }

  /** Every recording component's phrase for an event, with that component's level. */
  async function prepareEvent(
    rl: RunLayer,
    e: PieceEvent,
  ): Promise<{ buffer: AudioBuffer; level: number }[] | null> {
    if (!decisions) return null;
    const parts: { buffer: AudioBuffer; level: number }[] = [];
    for (const { component, resolution } of decisions.used.get(rl.layer.id) ?? []) {
      if (resolution.method !== 'recording') continue;
      const [asset, region] = decisions.phraseFor(rl.layer.id, resolution, e);
      const made = phrase(asset, region);
      if (!made) return null;
      parts.push({ buffer: await made, level: 10 ** ((component?.gain_db ?? 0) / 20) });
    }
    return parts;
  }

  /**
   * `_render_event` and `_events`: each phrase at the event's pitch and stretch (one playback
   * rate), through its own low-pass, at its level (the event's gain plus the layer's gain curve
   * at its onset, less the curve's base), faded in, then placed: equal-power pan with the far
   * ear delayed and a shelf for sources behind, or a pan that moves.
   */
  function scheduleEvent(
    r: Run,
    rl: RunLayer,
    e: PieceEvent,
    parts: readonly { buffer: AudioBuffer; level: number }[],
  ): void {
    if (!decisions) return;
    const at = r.originContext + (e.onset_s - r.originPiece);
    if (at < context.currentTime + 0.01) return; // too late to start whole: skipped
    const layer = rl.layer as EventLayer & { timing?: { fade_in_s?: number } };
    const automation = decisions.automation.get(layer.id)?.gain_db;
    const curve = decisions.gainDb(layer.id, e.onset_s) - (automation?.base ?? 0);
    const level = 10 ** ((e.gain_db + curve) / 20);
    const rate = e.pitch_ratio * (Math.abs(e.stretch - 1) > 1e-3 ? 1 / e.stretch : 1);
    const fade = layer.timing?.fade_in_s ?? 0;
    const cr = context.sampleRate;
    for (const part of parts) {
      const duration = part.buffer.duration / rate;
      const source = new AudioBufferSourceNode(context, {
        buffer: part.buffer,
        playbackRate: rate,
      });
      const nodes: AudioNode[] = [source];
      let tail: AudioNode = source;
      const lowpass = e.lowpass_hz !== null ? lowpassFor(e.lowpass_hz, cr) : null;
      if (lowpass) {
        const filter = iir(context, lowpass);
        tail = tail.connect(filter);
        nodes.push(filter);
      }
      const gain = new GainNode(context, { gain: 0 });
      const target = level * part.level;
      if (fade > 0) {
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(target, at + Math.min(duration, fade));
      } else {
        gain.gain.setValueAtTime(target, at);
      }
      tail.connect(gain);
      nodes.push(gain);
      const left = new GainNode(context, { gain: 0 });
      const right = new GainNode(context, { gain: 0 });
      const merger = new ChannelMergerNode(context, { numberOfInputs: 2 });
      nodes.push(left, right, merger);
      const pan = (az: number) => {
        const p = Math.sin((az * Math.PI) / 180);
        const th = ((p + 1) * Math.PI) / 4;
        return { l: Math.cos(th), r: Math.sin(th), p };
      };
      let out: AudioNode = merger;
      if (e.speed_deg_per_s) {
        const points = Math.max(2, Math.ceil(duration * 100));
        const az = (t: number) =>
          ((((e.azimuth_deg + e.speed_deg_per_s * t + 180) % 360) + 360) % 360) - 180;
        const ls = new Float32Array(points);
        const rs = new Float32Array(points);
        for (let k = 0; k < points; k += 1) {
          const g = pan(az((duration * k) / (points - 1)));
          ls[k] = g.l;
          rs[k] = g.r;
        }
        left.gain.setValueCurveAtTime(ls, at, duration);
        right.gain.setValueCurveAtTime(rs, at, duration);
        gain.connect(left).connect(merger, 0, 0);
        gain.connect(right).connect(merger, 0, 1);
      } else {
        const g = pan(e.azimuth_deg);
        left.gain.value = g.l;
        right.gain.value = g.r;
        const d = Math.round(Math.abs(g.p) * 0.00063 * cr);
        const delay =
          d > 0 ? new DelayNode(context, { delayTime: d / cr, maxDelayTime: 0.01 }) : null;
        const far = g.p > 0 ? left : right;
        gain.connect(left);
        gain.connect(right);
        if (delay) {
          nodes.push(delay);
          far.connect(delay).connect(merger, 0, far === left ? 0 : 1);
          (far === left ? right : left).connect(merger, 0, far === left ? 1 : 0);
        } else {
          left.connect(merger, 0, 0);
          right.connect(merger, 0, 1);
        }
        const rear = Math.max(
          0,
          (Math.abs(((((e.azimuth_deg + 180) % 360) + 360) % 360) - 180) - 90) / 90,
        );
        if (rear > 0) {
          const shelfNode = iir(context, shelf('highshelf', 3500, -4 * rear, 0.6, cr));
          out = merger.connect(shelfNode);
          nodes.push(shelfNode);
        }
      }
      out.connect(rl.input);
      source.start(at);
      source.stop(at + duration + 0.05);
      const voice: Voice = { source, endsAt: at + duration };
      r.voices.push(voice);
      source.onended = () => {
        for (const node of nodes) node.disconnect();
        r.voices = r.voices.filter((each) => each !== voice);
      };
    }
    rl.segments += 1;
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

  /** Keep a run's gain curves scheduled to the horizon and its slices prepared ahead. */
  function fillRun(r: Run): Promise<unknown> | undefined {
    if (r.ending) return undefined;
    const now = context.currentTime;
    const until = now + HORIZON_SECONDS;
    const ahead = pieceTime(r, now + PREPARE_AHEAD_SECONDS);
    const soonest = pieceTime(r, Math.max(now + 0.05, r.originContext));
    const due = decisions?.eventsBetween(soonest, ahead);
    for (const rl of r.layers.values()) {
      if (rl.layer.behaviour !== 'continuous') {
        for (const e of due?.get(rl.layer.id) ?? []) {
          const key = `${e.seed}:${e.onset_s}`;
          if (rl.events.has(key)) continue;
          rl.events.add(key);
          const job = prepareEvent(rl, e).then(
            (parts) => {
              if (!parts) rl.events.delete(key);
              else if (!r.ending) scheduleEvent(r, rl, e, parts);
            },
            (error: unknown) => {
              rl.events.delete(key);
              const known = `${rl.layer.id}:${String(error)}`;
              if (!failed.has(known)) {
                failed.add(known);
                console.warn(`AURA: a piece's recording didn't load (${rl.layer.id}):`, error);
              }
            },
          );
          r.pending.add(job);
          void job.finally(() => r.pending.delete(job));
        }
        if (rl.events.size > 512) {
          for (const key of rl.events) {
            if (Number(key.split(':')[1]) < soonest - 60) rl.events.delete(key);
          }
        }
        continue;
      }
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
      for (const i of segmentRange(from, pieceTime(r, now + PREPARE_AHEAD_SECONDS))) {
        if (rl.scheduled.has(i) || rl.preparing.has(i)) continue;
        rl.preparing.add(i);
        const job = inTurn(() => prepare(rl, i)).then(
          (slices) => {
            rl.preparing.delete(i);
            if (!slices) return;
            if (r.ending) {
              for (const slice of slices) hold(-slice.bytes);
              return;
            }
            rl.scheduled.add(i);
            scheduleSegment(r, rl, i, slices);
          },
          (error: unknown) => {
            rl.preparing.delete(i);
            const key = `${rl.layer.id}:${String(error)}`;
            if (!failed.has(key)) {
              failed.add(key);
              console.warn(`AURA: a piece's recording didn't load (${rl.layer.id}):`, error);
            }
          },
        );
        r.pending.add(job);
        void job.finally(() => r.pending.delete(job));
      }
      for (const i of rl.scheduled)
        if (i < Math.floor(from / SEGMENT_S) - 2) rl.scheduled.delete(i);
    }
    return r.pending.size ? Promise.all([...r.pending]) : undefined;
  }

  function fill(): Promise<unknown> | undefined {
    if (!playing || disposed || !run) return undefined;
    return fillRun(run);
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
      // an event layer's gain curve goes into each event's own level, as in Python
      const automation = new GainNode(context, { gain: layer.behaviour === 'continuous' ? 0 : 1 });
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
        preparing: new Set(),
        events: new Set(),
        driftPeriod: drift,
        driftPoints: new Map(),
        automatedUntil: -1,
        segments: 0,
      });
    }
    previous?.connect(sum);
    return {
      originContext,
      originPiece,
      gain,
      nodes,
      layers,
      pending: new Set(),
      voices: [],
      ending: false,
    };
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
    void fill();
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
      peakDecodedBytes = decodedBytes;
      if (playing) begin(Math.max(glide, PIECE_FADE_IN_SECONDS));
    },
    setBank(next) {
      if (disposed) return;
      bank = next;
      gains.clear();
      void fill();
    },
    setFetch(next) {
      if (disposed) return;
      fetchBytes = next;
      failed.clear();
      void fill();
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
      const chunked = new Set((piece?.recordings ?? []).map((each) => each.asset));
      return {
        id: piece?.id ?? null,
        position: run && playing ? pieceTime(run, context.currentTime) : null,
        hasBank:
          needed.size > 0 &&
          [...needed].every((id) => (chunked.has(id) ? fetchBytes !== null : bank.has(id))),
        decodedBytes,
        peakDecodedBytes,
        layers: (piece?.manifest.layers ?? []).map((layer) => ({
          id: layer.id,
          label: piece?.labels?.[layer.id] ?? layerLabel(layer),
          role: layerRole(layer),
          ...settingOf(layer.id),
          segments: run?.layers.get(layer.id)?.segments ?? 0,
          unsupported: unsupported(layer),
        })),
      };
    },
  };
}

/**
 * A layer's name as the manifest gives it, without its production note ("Canopy wind
 * (recorded)" → "Canopy wind"), else its id.
 */
function layerLabel(layer: ManifestLayer): string {
  const name = layer.name;
  return name ? name.replace(/\s*\([^)]*\)\s*$/, '').trim() || name : layer.id;
}

/** A manifest layer's role (bed, texture, event, …); the schema requires one. */
function layerRole(layer: ManifestLayer): string {
  return layer.role ?? 'bed';
}
