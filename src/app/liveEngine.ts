import {
  createEngine,
  createRandomSource,
  FLAGSHIP_PRESETS,
  loadEngineWorklets,
  MODE_DEFINITIONS,
} from '../engine/index.ts';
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

export function createLiveEngineHost(): EngineHost {
  return createEngineHost<AudioContext>({
    signals: browserSignals(),
    // The lock screen: the Soundscape, with the Mode and AURA beneath.
    describe(snapshot) {
      const shown = nowPlaying(snapshot, snapshot.mode);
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
    createEngine(context, seed) {
      // The designed Modes and their flagship Presets: Deep Focus (the default Mode) plays its
      // flagship Soundscape and evolves through its Scenes.
      const library = { context, presets: FLAGSHIP_PRESETS, modes: MODE_DEFINITIONS };
      return createEngine(
        seed === null ? library : { ...library, random: createRandomSource(seed) },
      );
    },
  });
}
