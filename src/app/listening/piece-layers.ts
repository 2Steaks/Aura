/**
 * A soundscape-skills piece's layers (ADR 0027): one level each, under the listener's control,
 * remembered per piece. The engine plays each layer as designed at 1; 0 silences it.
 */
import type { EngineHost } from '../engine-host.ts';
import type { SettingsRepository } from '../settings.ts';

/** Set a layer's level on the engine and remember it for this piece. */
export function setPieceLayerLevel(
  audio: EngineHost,
  settings: SettingsRepository,
  piece: string,
  layer: string,
  level: number,
): void {
  audio.setPieceLayer(layer, { level, muted: false });
  const saved = settings.load();
  settings.save({
    ...saved,
    pieceLayers: {
      ...saved.pieceLayers,
      [piece]: { ...saved.pieceLayers[piece], [layer]: level },
    },
  });
}

/** The remembered levels onto the engine for the piece now playing, if it has one. */
export function applyRememberedPieceLayers(audio: EngineHost, settings: SettingsRepository): void {
  const piece = audio.getState().engine?.piece;
  if (!piece?.id) return;
  const remembered = settings.load().pieceLayers[piece.id] ?? {};
  for (const layer of piece.layers) {
    const level = remembered[layer.id];
    if (level !== undefined && level !== layer.level) audio.setPieceLayer(layer.id, { level });
  }
}
