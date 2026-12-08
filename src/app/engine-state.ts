/**
 * The live engine state, put back (architecture review, candidate 2): one projection from an
 * engine snapshot onto a new engine. The Audio Lifecycle controller uses it when a context is
 * lost and a fresh engine is made, so every control the listener set survives, and a new control
 * joins the list once rather than at each recovery site.
 */
import type { Engine, EngineSnapshot, LayerId, MacroId, ParameterId } from '../engine/index.ts';

/** Set a new engine to the snapshot's Mode, controls, overrides and sources. */
export function applyEngineSnapshot(engine: Engine, snapshot: EngineSnapshot): void {
  engine.setMode(snapshot.mode, snapshot.preset ?? undefined);
  for (const [id, value] of Object.entries(snapshot.macros)) {
    engine.setMacro(id as MacroId, value);
  }
  for (const [layer, level] of Object.entries(snapshot.overrides.layerLevels)) {
    engine.setLayerLevel(layer as LayerId, level);
  }
  for (const [id, value] of Object.entries(snapshot.overrides.parameters)) {
    engine.setParameter(id as ParameterId, value);
  }
  engine.setVolume(snapshot.volume);
  engine.setNature(snapshot.nature.blend);
  for (const { id, level, muted } of snapshot.piece.layers) {
    if (level !== 1 || muted) engine.setPieceLayer(id, { level, muted });
  }
  engine.setQualityTier(snapshot.qualityTier);
  engine.setPreferenceBias(snapshot.preferenceBias);
}
