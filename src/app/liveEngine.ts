import {
  createEngine,
  createRandomSource,
  loadEngineWorklets,
  MODE_DEFINITIONS,
} from '../engine/index.ts';
import { createEngineAssets } from './engine-assets.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from './soundscape-catalogue.ts';

/** Where piece recordings are served from: an R2 bucket's public domain, or the app itself. */
const PIECES_BASE_URL: string = ((base: string) => (base.endsWith('/') ? base : `${base}/`))(
  (import.meta.env.VITE_PIECES_BASE_URL as string | undefined) || import.meta.env.BASE_URL,
);
import { createEngineHost, type EngineHost } from './engine-host.ts';
import { nowPlaying } from './now-playing.ts';
import { browserSignals } from './platform-signals.ts';

/**
 * The production engine host: one live AudioContext, created inside the first tap.
 *
 * Autoplay rules (iOS Safari especially) only let audio start inside a user gesture. The
 * context must be created and `resume()` called synchronously in the tap handler, not after an
 * `await`, which the host does in `start`. The engine's AudioWorklet module then loads (a few
 * milliseconds, once per context) before the engine is created and started; once the context
 * is running, starting a little later is allowed.
 */
interface AudioSessionNavigator {
  audioSession?: { type: string };
}

export function createLiveEngineHost(
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): EngineHost {
  // One protocol for every recorded asset: the Pulse's hits, the recorded sets, the pieces'
  // chunks and the reduced tier's rendered bed (architecture review, candidate 4).
  const assets = createEngineAssets<AudioContext>({ piecesBase: PIECES_BASE_URL });
  return createEngineHost<AudioContext>({
    signals: browserSignals(),
    // The lock screen's play: never a flagship, which nobody chooses (2026-12-07).
    resumable: (preset) => catalogue.isOffered(preset),
    // The lock screen: the Soundscape, with the Mode and AURA beneath.
    describe(snapshot) {
      const shown = nowPlaying(snapshot, snapshot.mode, catalogue);
      return { title: shown.soundscape, artist: `${shown.modeName} · AURA` };
    },
    openContext() {
      // Safari 17+: play through the ringer/silent switch like a media app would.
      const session = (navigator as AudioSessionNavigator).audioSession;
      if (session) session.type = 'playback';
      return new AudioContext({ latencyHint: 'playback' });
    },
    prepare: async (context) => {
      await loadEngineWorklets(context);
    },
    assets,
    createEngine(context, seed) {
      // The designed Modes and their flagship Presets: Deep Focus (the default Mode) plays its
      // flagship Soundscape and evolves through its Scenes. The host installs the recorded
      // assets on every engine it makes.
      const library = { context, presets: catalogue.presets, modes: MODE_DEFINITIONS };
      return createEngine(
        seed === null ? library : { ...library, random: createRandomSource(seed) },
      );
    },
  });
}
