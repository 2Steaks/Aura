/**
 * The developer view's calls (audio-engine ticket 01 onwards), bound to the injected services.
 * The view predates the hosts and reads a snapshot back after every call; these bindings keep
 * that shape so it stays usable at `?dev` until the real interface covers every control.
 */
import type {
  Engine,
  EngineSnapshot,
  LayerId,
  MacroId,
  ParameterId,
  PreferenceBias,
  QualityTier,
} from '../engine/index.ts';
import type { AppServices } from './services.ts';

export function bindLive({ audio, personalisation: p }: AppServices) {
  const liveState = (): EngineSnapshot | null => audio.getState().engine;
  const after =
    <A extends unknown[]>(call: (...args: A) => void) =>
    (...args: A): EngineSnapshot | null => {
      call(...args);
      return liveState();
    };
  return {
    liveState,
    liveOutputLevel: () => audio.outputLevel(),
    startLive(): Promise<EngineSnapshot> {
      audio.start();
      return new Promise((resolve, reject) => {
        const check = () => {
          const { engine, problem } = audio.getState();
          if (engine?.playing) {
            unsubscribe();
            resolve(engine);
          } else if (problem) {
            unsubscribe();
            reject(new Error(problem));
          }
        };
        const unsubscribe = audio.subscribe(check);
        check();
      });
    },
    stopLive: after(() => audio.stop()),
    setLiveSeed: after((seed: number, configure?: (engine: Engine) => void) =>
      audio.reseed(seed, configure),
    ),
    setLiveLayerLevel: after((layer: LayerId, level: number) => audio.setLayerLevel(layer, level)),
    setLiveParameter: after((id: ParameterId, value: number) => audio.setParameter(id, value)),
    setLiveMacro: after((id: MacroId, value: number) => audio.setMacro(id, value)),
    setLiveQualityTier: after((tier: QualityTier) => audio.setQualityTier(tier)),
    setLivePreferenceBias: after((bias: PreferenceBias) => audio.setPreferenceBias(bias)),
    livePreference: p.preference,
    startLiveSession: p.session.start,
    endLiveSession: () => p.session.end('user-stop'),
    recordLiveFeedback: p.session.recordFeedback,
    markLiveTextureDistracting: p.session.markTextureDistracting,
    setLiveTextureBanned: p.session.setTextureBanned,
    liveTextures: p.textures,
    liveHistory: p.history,
    deleteLiveSession: p.deleteSession,
    rateLive: (snapshot: EngineSnapshot, liked: boolean) => p.session.rate(snapshot, liked),
    noteLiveMacro: p.session.noteMacro,
    addLiveFavourite: p.addFavourite,
    liveFavourites: p.favourites,
    removeLiveFavourite: p.removeFavourite,
    liveProfile: p.profile,
    undoLive: p.undo,
    setLiveLocked: p.setLocked,
    liveSettings: p.settings,
    setLiveLearning: p.setLearning,
    setLiveApplied: p.setApplied,
    excludeLiveSession: p.session.exclude,
    resetLiveMode: p.resetMode,
    resetLiveAll: p.resetAll,
    exportLiveData: p.exportData,
    checkLiveImport: p.checkImport,
    importLiveData: p.importData,
  };
}
