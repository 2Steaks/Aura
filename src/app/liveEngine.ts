import {
  createEngine,
  createRandomSource,
  loadEngineWorklets,
  MODE_DEFINITIONS,
} from '../engine/index.ts';
import { loadBeatSamples } from './beat-samples.ts';
import { loadNoiseBed } from './noise-bed.ts';
import { loadRecorded } from './recorded.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from './soundscape-catalogue.ts';

/** Where piece recordings are served from: an R2 bucket's public domain, or the app itself. */
const PIECES_BASE_URL: string = ((base: string) => (base.endsWith('/') ? base : `${base}/`))(
  (import.meta.env.VITE_PIECES_BASE_URL as string | undefined) || import.meta.env.BASE_URL,
);
import { createEngineHost, type EngineHost } from './engine-host.ts';
import { nowPlaying } from './now-playing.ts';
import { browserSignals } from './platform-signals.ts';

/** One encoded file from the pieces/beds base (R2 in production, `public/` locally). */
async function fetchPieces(url: string): Promise<ArrayBuffer> {
  const response = await fetch(`${PIECES_BASE_URL}${url}`);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.arrayBuffer();
}

/**
 * The production engine host: one live AudioContext, created inside the first tap.
 *
 * Autoplay rules (iOS Safari especially) only let audio start inside a user gesture. The
 * context must be created and `resume()` called synchronously in the tap handler, not after an
 * `await`, which the host does in `start`. The engine's AudioWorklet module then loads (a few
 * milliseconds, once per context) before the engine is created and started; once the context
 * is running, starting a little later is allowed.
 */
/** How long after an engine is made its beat samples start loading: past the start of the sound. */
const BEAT_SAMPLES_DELAY_MS = 1500;

interface AudioSessionNavigator {
  audioSession?: { type: string };
}

export function createLiveEngineHost(
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): EngineHost {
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
    loadNoiseBed: (context, presetId) => loadNoiseBed(context, presetId, fetchPieces),
    createEngine(context, seed) {
      // The designed Modes and their flagship Presets: Deep Focus (the default Mode) plays its
      // flagship Soundscape and evolves through its Scenes.
      const library = { context, presets: catalogue.presets, modes: MODE_DEFINITIONS };
      const engine = createEngine(
        seed === null ? library : { ...library, random: createRandomSource(seed) },
      );
      // The beat's recorded hits load once the sound has started, so decoding them never
      // competes with the start itself (nothing waits for them; the first load is shared).
      setTimeout(() => {
        void loadBeatSamples(context).then((bank) => {
          if (bank) engine.setBeatSamples(bank);
        });
        // The recorded sets (ADR 0025, ADR 0026), likewise: a Soundscape's bed plays until then.
        void loadRecorded(context).then((bank) => {
          if (bank) engine.setRecordedBank(bank);
        });
      }, BEAT_SAMPLES_DELAY_MS);
      // A piece's recordings (ADR 0027): the engine asks for each chunk as it needs it, from
      // Cloudflare R2 (`VITE_PIECES_BASE_URL`, set at build), else from the app's own `public/`.
      engine.setPieceFetch(fetchPieces);
      return engine;
    },
  });
}
