/**
 * The app's recorded assets, installed on an engine (architecture review, candidate 4): the
 * engine never fetches, so the app fetches and decodes the Pulse's hits, the recorded sets, a
 * rendered noise bed and the chunks a piece or a Nature recording plays. This module owns that
 * whole protocol — one base for the app's own files, one for the pieces, one decode cache per
 * context, one failure policy, and one rule for when each input reaches the engine.
 *
 * The bank loads start after the sound has started (they must not compete with the first
 * start); a bed is loaded when the snapshot demands one, stale requests dropped. Every engine
 * (start, recovery, reseed) is installed through the same call, so none is forgotten.
 */
import {
  BEAT_SAMPLE_SETS,
  createBeatBank,
  noiseBedFor,
  RECORDED_SETS,
  type BeatSampleBank,
  type BeatSampleSet,
  type NoiseBed,
  type NoiseBedBank,
  type RecordedBank,
  type RecordedSet,
} from '../engine/asset-manifests.ts';
import type { Engine } from '../engine/index.ts';

/** The two calls the lifecycle makes on an engine. Both are safe to ignore. */
export interface EngineAssets<C> {
  /**
   * Install what an engine needs from the moment it exists: the recording fetch, then the
   * once-per-context banks when they land. Resolves once the banks have been offered.
   */
  install(context: C, engine: Engine): Promise<void>;
  /**
   * Bring the rendered noise bed in line with the snapshot: a reduced-tier Preset with a bed
   * gets it, anything else clears it. A request overtaken by a newer one is dropped.
   */
  update(context: C, engine: Engine): Promise<void>;
}

export interface EngineAssetsOptions {
  /** The app's own files (beats, recorded sets), default the built app's base URL. */
  readonly base?: string;
  /** The pieces and beds (R2 in production, the app locally), default `base`. */
  readonly piecesBase?: string;
  /** Raw bytes for one URL. Tests supply their own; production uses `fetch`. */
  readonly fetchBytes?: (url: string) => Promise<ArrayBuffer>;
  /** How long after install the banks start loading, ms: past the start of the sound. */
  readonly bankDelayMs?: number;
  /** The hit sets (tests pass their own); default the shipped manifest. */
  readonly beatSets?: Readonly<Record<string, BeatSampleSet>>;
  /** The recorded sets (tests pass their own); default the shipped manifest. */
  readonly recordedSets?: Readonly<Record<string, Pick<RecordedSet, 'files'>>>;
  /** The bed for a Preset (tests pass their own); default the shipped beds. */
  readonly bedFor?: (presetId: string) => NoiseBed | null;
}

const withSlash = (base: string) => (base.endsWith('/') ? base : `${base}/`);

interface Banks {
  readonly beat: Promise<BeatSampleBank | null>;
  readonly recorded: Promise<RecordedBank | null>;
}

interface Library {
  readonly context: BaseAudioContext;
  readonly decode: (url: string) => Promise<AudioBuffer | null>;
  readonly bytes: (url: string) => Promise<ArrayBuffer>;
  /** The once-per-context banks; created the first time an engine asks for them. */
  banks: Banks | null;
  /** Whether an install has already scheduled the banks (a recovery reuses them). */
  banksStarted: boolean;
  /** The bed's first decoded chunk, per Preset. */
  readonly beds: Map<string, Promise<NoiseBedBank | null>>;
}

interface Demand {
  /** The Preset whose bed the engine should hold; null for none. `undefined`: never asked. */
  preset: string | null | undefined;
  /** A newer request makes an older answer stale. */
  request: number;
}

export function createEngineAssets<C extends BaseAudioContext = BaseAudioContext>(
  options: EngineAssetsOptions = {},
): EngineAssets<C> {
  const base = withSlash(options.base ?? import.meta.env.BASE_URL);
  const piecesBase = withSlash(
    options.piecesBase ??
      ((import.meta.env.VITE_PIECES_BASE_URL as string | undefined) || import.meta.env.BASE_URL),
  );
  const fetchBytes =
    options.fetchBytes ??
    (async (url: string) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return response.arrayBuffer();
    });
  const beatSets = options.beatSets ?? BEAT_SAMPLE_SETS;
  const recordedSets = options.recordedSets ?? RECORDED_SETS;
  const bedFor = options.bedFor ?? noiseBedFor;
  const bankDelayMs = options.bankDelayMs ?? 1500;

  const libraries = new WeakMap<BaseAudioContext, Library>();
  const demands = new WeakMap<Engine, Demand>();

  function library(context: BaseAudioContext): Library {
    const known = libraries.get(context);
    if (known) return known;
    const decoded = new Map<string, Promise<AudioBuffer | null>>();
    const decode = (url: string): Promise<AudioBuffer | null> => {
      const cached = decoded.get(url);
      if (cached) return cached;
      const load = fetchBytes(url)
        .then((bytes) => context.decodeAudioData(bytes))
        .catch(() => null);
      decoded.set(url, load);
      return load;
    };
    const bytes = (url: string) => fetchBytes(`${piecesBase}${url}`);
    const lib: Library = {
      context,
      decode,
      bytes,
      banks: null,
      banksStarted: false,
      beds: new Map(),
    };
    libraries.set(context, lib);
    return lib;
  }

  function startBanks(lib: Library): Banks {
    if (lib.banks) return lib.banks;
    const beat = (async (): Promise<BeatSampleBank | null> => {
      const files = [
        ...new Set(Object.values(beatSets).flatMap((set) => set.samples.map((s) => s.file))),
      ];
      const decoded = await Promise.all(
        files.map(async (file): Promise<[string, AudioBuffer] | null> => {
          const buffer = await lib.decode(`${base}${file}`);
          return buffer ? [file, buffer] : null;
        }),
      );
      const found = decoded.filter((each): each is [string, AudioBuffer] => each !== null);
      if (found.length < files.length) {
        console.warn(
          `AURA: ${files.length - found.length} beat samples didn't load; those hits are synthesised.`,
        );
      }
      return found.length > 0 ? createBeatBank(new Map(found), beatSets) : null;
    })();
    const recorded = (async (): Promise<RecordedBank | null> => {
      const entries = await Promise.all(
        Object.entries(recordedSets).map(async ([id, set]) => {
          const files = await Promise.all(set.files.map((file) => lib.decode(`${base}${file}`)));
          const kept = files.filter((each): each is AudioBuffer => each !== null);
          if (kept.length < set.files.length) {
            console.warn(`AURA: ${set.files.length - kept.length} files of ${id} didn't load.`);
          }
          return [id, kept] as const;
        }),
      );
      const bank = new Map(entries.filter(([, files]) => files.length > 0));
      return bank.size > 0 ? bank : null;
    })();
    lib.banks = { beat, recorded };
    return lib.banks;
  }

  async function installBanks(lib: Library, engine: Engine): Promise<void> {
    const banks = startBanks(lib);
    const [beat, recorded] = await Promise.all([banks.beat, banks.recorded]);
    if (beat) engine.setBeatSamples(beat);
    if (recorded) engine.setRecordedBank(recorded);
  }

  function bed(lib: Library, presetId: string): Promise<NoiseBedBank | null> {
    const known = lib.beds.get(presetId);
    if (known) return known;
    const bed = bedFor(presetId);
    if (!bed) return Promise.resolve(null);
    const first = bed.chunks[0];
    const load = (
      first
        ? lib.bytes(first.url).then((bytes) => lib.context.decodeAudioData(bytes))
        : Promise.reject(new Error(`the ${presetId} bed has no chunks`))
    )
      .then((buffer): NoiseBedBank => ({ bed, first: buffer, fetch: lib.bytes }))
      .catch((error: unknown) => {
        console.warn(`AURA: the ${presetId} bed didn't load; live noise plays.`, error);
        return null;
      });
    lib.beds.set(presetId, load);
    return load;
  }

  return {
    install(context, engine) {
      const lib = library(context);
      engine.setRecordingFetch(lib.bytes);
      if (lib.banksStarted) return installBanks(lib, engine);
      lib.banksStarted = true;
      return new Promise((resolve) => {
        setTimeout(() => resolve(installBanks(lib, engine)), bankDelayMs);
      });
    },
    async update(_context, engine) {
      const lib = library(_context);
      const snapshot = engine.getState();
      const wanted =
        snapshot.qualityTier === 'reduced' && snapshot.preset && bedFor(snapshot.preset)
          ? snapshot.preset
          : null;
      let demand = demands.get(engine);
      if (!demand) {
        demand = { preset: undefined, request: 0 };
        demands.set(engine, demand);
      }
      if (demand.preset === wanted) return;
      demand.preset = wanted;
      const request = ++demand.request;
      if (wanted === null) {
        engine.setNoiseBed(null);
        return;
      }
      const bank = await bed(lib, wanted);
      if (demand.request !== request) return;
      const now = engine.getState();
      if (now.qualityTier === 'reduced' && now.preset === wanted) engine.setNoiseBed(bank);
    },
  };
}
