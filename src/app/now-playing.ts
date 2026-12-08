/** What the Listening view names as playing, from the engine's snapshot (pure). */
import type { EngineSnapshot, ModeId } from '../engine/index.ts';
import { MODE_COPY } from './copy.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from './soundscape-catalogue.ts';

export interface NowPlaying {
  readonly mode: ModeId;
  readonly modeName: string;
  /**
   * The Soundscape: the Scene the conductor holds while playing, else the Preset's own name
   * where it says more than the Mode's, else the Mode's tagline.
   */
  readonly soundscape: string;
}

export function nowPlaying(
  snapshot: EngineSnapshot | null,
  chosenMode: ModeId,
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): NowPlaying {
  const mode = snapshot?.mode ?? chosenMode;
  const copy = MODE_COPY[mode];
  const preset = catalogue.byId(snapshot?.preset);
  const scene = snapshot?.playing ? snapshot.scene?.name : undefined;
  return {
    mode,
    modeName: copy.name,
    soundscape: scene ?? (preset ? catalogue.nameOf(preset) : copy.tagline),
  };
}
