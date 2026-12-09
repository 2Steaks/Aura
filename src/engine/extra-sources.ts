/**
 * The extra sound sources (architecture review, candidates 1 and 5): Nature, the recorded lanes
 * and a aura-studio piece play beside the dry mix, after the space stage. This collection owns
 * them whole: construction, what a Preset puts on each, the feed they share, their state, and
 * the lifecycle they have in common (start, fade, wind-down, dispose). The engine holds one
 * value and no longer knows which source needs a fetch, a bank or a scene.
 *
 * The sources keep their own interfaces internally; only what they share crosses this seam.
 */
import type { ControlClock } from './clock/control-clock.ts';
import type { PieceBank, PieceLayerSetting, ManifestPlayer } from './manifest/player.ts';
import { createManifestPlayer } from './manifest/player.ts';
import type { RecordingFetch } from './recorded/chunk.ts';
import type { NatureBlend, NatureScene } from './nature/grid.ts';
import { natureWeights } from './nature/grid.ts';
import {
  createNatureBus,
  type NatureBus,
  type NatureState,
  type NatureTrims,
} from './nature/nature-bus.ts';
import type { NatureRecordings } from './nature/recordings.ts';
import type { SelectedPreset } from './modes/preset-selection.ts';
import type { RecordedBank, RecordedBus, RecordedState } from './recorded/recorded-bus.ts';
import { createRecordedBus } from './recorded/recorded-bus.ts';
import type { RandomSource } from './random/random-source.ts';

/** How fast a Nature Soundscape's scene follows the blender's marker (as the blend does). */
const BLEND_GLIDE_SECONDS = 0.25;

/** The three extra sources' state, as the engine's snapshot reports it. */
export interface ExtraSourcesState {
  readonly nature: NatureState;
  readonly recorded: RecordedState;
  readonly piece: ReturnType<ManifestPlayer['state']>;
}

export interface ExtraSourcesOptions {
  readonly context: BaseAudioContext;
  /** The engine's root random source; the sources fork their own labelled streams. */
  readonly random: RandomSource;
  readonly clock: ControlClock;
  /** Whether the engine's AudioWorklet modules are loaded (Nature's synthesised sources). */
  readonly worklets: boolean;
  /** The imported Nature recordings, by source id (ADR 0029). */
  readonly recordings: NatureRecordings;
}

export interface ExtraSources {
  /** The sources' outputs, in summing order: Nature, the recorded lanes, then the piece. */
  readonly outputs: readonly AudioNode[];
  /**
   * Put a Preset's own extras on the sources over `seconds`: its Nature scene (the listener's
   * blend where the Preset says it moves it), its recorded lanes and its piece.
   */
  select(selected: SelectedPreset, trims: NatureTrims, seconds: number): void;
  /** How the Mode tempers each Nature source, dB, gliding over `seconds` (0: at once). */
  setTrims(trims: NatureTrims, seconds: number): void;
  /**
   * The listener's Nature blend, or null for off. A Nature Soundscape's own scene follows it
   * while the Soundscape plays; `atOnce` (nothing sounding) skips the glide.
   */
  setNature(blend: NatureBlend | null, atOnce: boolean, selected: SelectedPreset): void;
  /** How the Preset's piece and Nature's recorded sources fetch their chunks. */
  setRecordingFetch(fetch: RecordingFetch | null): void;
  /** Whole decoded recordings for a piece without chunks (tests). */
  setPieceBank(bank: PieceBank): void;
  /** The decoded sets the recorded lanes play (ADR 0025, ADR 0026). */
  setRecordedBank(bank: RecordedBank): void;
  /** The Preset's piece layer level and mute. */
  setPieceLayer(layerId: string, setting: Partial<PieceLayerSetting>): void;
  state(): ExtraSourcesState;
  start(): void;
  stop(fadeSeconds: number): void;
  /** The sleep timer's wind-down, 0–1. Only the sources that recede by role receive it. */
  setWindDown(progress: number): void;
  dispose(fadeSeconds: number): void;
}

/**
 * Build the three sources and keep everything only they share. The random streams keep their
 * labels, so every existing render is unchanged.
 */
export function createExtraSources({
  context,
  random,
  clock,
  worklets,
  recordings,
}: ExtraSourcesOptions): ExtraSources {
  const nature: NatureBus = createNatureBus(
    context,
    random.fork('nature'),
    clock,
    worklets,
    recordings,
  );
  const recorded: RecordedBus = createRecordedBus(context, random.fork('stems'), clock);
  const piece: ManifestPlayer = createManifestPlayer(context, random.fork('piece'), clock);

  /** The scene the selected Preset plays: its own, or a Nature Soundscape's live blend. */
  function sceneFor(selected: SelectedPreset): NatureScene | null {
    if (!selected.nature) return null;
    const blend = nature.state().blend;
    if (!selected.blendMovesScene || !blend) return selected.nature;
    return { mix: natureWeights(blend.x, blend.y), level: selected.nature.level };
  }

  return {
    outputs: [nature.output, recorded.output, piece.output],
    select(selected, trims, seconds) {
      nature.setTrims(trims, seconds);
      nature.setScene(sceneFor(selected), seconds);
      recorded.setLanes(selected.recorded ?? [], seconds);
      piece.setPiece(selected.piece ?? null, seconds);
    },
    setTrims(trims, seconds) {
      nature.setTrims(trims, seconds);
    },
    setNature(blend, atOnce, selected) {
      nature.set(blend, atOnce);
      // In a Nature Soundscape the blender moves the Soundscape itself.
      if (selected.blendMovesScene) {
        nature.setScene(sceneFor(selected), atOnce ? 0 : BLEND_GLIDE_SECONDS);
      }
    },
    setRecordingFetch(fetch) {
      piece.setFetch(fetch);
      nature.setFetch(fetch);
    },
    setPieceBank(bank) {
      piece.setBank(bank);
    },
    setRecordedBank(bank) {
      recorded.setBank(bank);
    },
    setPieceLayer(layerId, setting) {
      piece.setLayer(layerId, setting);
    },
    state() {
      return { nature: nature.state(), recorded: recorded.state(), piece: piece.state() };
    },
    start() {
      nature.start();
      recorded.start();
      piece.start();
    },
    stop(fadeSeconds) {
      nature.stop(fadeSeconds);
      recorded.stop(fadeSeconds);
      piece.stop(fadeSeconds);
    },
    setWindDown(progress) {
      nature.setWindDown(progress);
      piece.setWindDown(progress);
    },
    dispose(fadeSeconds) {
      nature.dispose(fadeSeconds);
      recorded.dispose(fadeSeconds);
      piece.dispose(fadeSeconds);
    },
  };
}
