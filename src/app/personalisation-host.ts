/**
 * The UI's personalisation host (handoff 4, made injectable in handoff 5): one personalisation
 * facade, opened on first use. A session opens when playback starts and closes when it ends;
 * feedback is recorded in the session, and the Mode's bias is handed back for the UI to give
 * the engine through its host. The UI never computes a bias itself.
 *
 * The personalisation facade is also the favourites, session-history, profile and
 * data-management interface the UI reads: production opens it on IndexedDB, tests on the
 * in-memory store, with nothing else different.
 *
 * When the bias is applied: at the start of a session, and during it at most once every
 * `REAPPLY_INTERVAL_MS` (feedback in between is learned at once, heard at the next
 * re-application), each change gliding in through the engine's macros.
 */
import {
  PREFERENCE_DIMENSIONS,
  type EngineSnapshot,
  type MacroId,
  type ModeId,
  type PreferenceBias,
  type PreferenceDimension,
  type TextureSource,
} from '../engine/index.ts';
import type {
  Favourite,
  FavouriteDetails,
  ImportCheck,
  ModePreference,
  ModeTexturePreference,
  Personalisation,
  PersonalisationSettings,
  ProfileView,
  SessionEndReason,
  SessionSummary,
} from '../personalisation/index.ts';

/** During a session, the bias changes audibly at most this often. */
export const REAPPLY_INTERVAL_MS = 60_000;
/** A drag settles this long after its last movement; then it counts as one adjustment. */
export const ADJUSTMENT_SETTLE_MS = 1500;

type Apply = (bias: PreferenceBias) => void;

/**
 * The live session and the feedback that shapes it (architecture review): the stateful half of
 * the host. Starting, ending, heartbeat, rating and the feedback a drag or a tap gives all
 * belong to the session playing; the data screens read the facade through `open()` instead.
 */
export interface PersonalisationSession {
  /** Open a session (ending any left open); resolves with the bias to apply now. */
  start(mode: ModeId, preset?: string | null): Promise<PreferenceBias>;
  /**
   * End the session playing, if any, and say why; `snapshot` (what was audible) lets it be
   * rated afterwards. Resolves with the ended session's id, or null if none was open.
   */
  end(reason?: SessionEndReason, snapshot?: EngineSnapshot, at?: number): Promise<string | null>;
  /** The id of the session playing, or null. */
  id(): string | null;
  /** Heartbeat for the session playing: its length survives the tab closing. */
  touch(): Promise<void>;
  /** Like or dislike a past session (as heard at its end). False if it can't be rated. */
  rateSession(id: string, liked: boolean): Promise<boolean>;
  /**
   * Like or dislike what is playing now (or, with `sessionId`, a past session). Learned at
   * once, but deliberately not applied: a rating never changes the sound at the moment of
   * rating (it is heard from the next re-application).
   */
  rate(snapshot: EngineSnapshot, liked: boolean, sessionId?: string): Promise<void>;
  /**
   * Record "less" or "more" of a dimension in the Mode playing. `apply` receives the new bias
   * now if it hasn't changed audibly for `REAPPLY_INTERVAL_MS`, otherwise when that has passed.
   */
  recordFeedback(
    mode: ModeId,
    dimension: PreferenceDimension,
    direction: -1 | 1,
    apply: Apply,
  ): Promise<void>;
  /** "This texture is distracting" in the Mode playing; heard as other feedback is. */
  markTextureDistracting(mode: ModeId, texture: TextureSource, apply: Apply): Promise<void>;
  /** Ban or unban a texture in a Mode: an explicit choice, applied at once. */
  setTextureBanned(mode: ModeId, texture: TextureSource, banned: boolean): Promise<PreferenceBias>;
  /**
   * The listener moved a macro from `from` to `to` during playback. One drag (however many
   * steps) becomes one adjustment once it settles, in the direction it ended up; macros that
   * are not preference dimensions (space, texture) are not learned from here.
   */
  noteMacro(mode: ModeId, id: MacroId, from: number, to: number): void;
  /** "Don't learn from this session", for the session playing. */
  exclude(): Promise<void>;
}

export interface PersonalisationHost {
  /** The facade itself, once open: queries, favourites and data management. */
  open(): Promise<Personalisation>;
  /** The live session and the feedback that shapes it. */
  readonly session: PersonalisationSession;
  /** The current bias for a Mode (all 0 for a new profile). */
  bias(mode: ModeId): Promise<PreferenceBias>;
  /** What the model concludes for a Mode (per dimension: lean, confidence, evidence). */
  preference(mode: ModeId): Promise<ModePreference>;
  /** Per texture in a Mode: weight, ban and evidence. */
  textures(mode: ModeId): Promise<ModeTexturePreference>;
  /** The session history, newest first. */
  history(): Promise<readonly SessionSummary[]>;
  /** Delete a session and its influence. */
  deleteSession(id: string): Promise<void>;
  /** Save what is playing now as a favourite, with a name and the listener's overrides. */
  addFavourite(snapshot: EngineSnapshot, details?: FavouriteDetails): Promise<Favourite>;
  /** Rename a favourite (empty clears the name). */
  renameFavourite(id: string, name: string): Promise<void>;
  /** Every favourite, newest first. */
  favourites(): Promise<readonly Favourite[]>;
  /** Remove a favourite (and the signal it gave). */
  removeFavourite(id: string): Promise<void>;
  /** The personal sound profile for a Mode, with explanations. */
  profile(mode: ModeId): Promise<ProfileView>;
  /** Undo a dimension's learned bias in a Mode: an explicit correction, applied at once. */
  undo(mode: ModeId, dimension: PreferenceDimension): Promise<PreferenceBias>;
  /** Lock or unlock a dimension in a Mode (the bias itself doesn't change). */
  setLocked(mode: ModeId, dimension: PreferenceDimension, locked: boolean): Promise<void>;
  /** The learning controls. */
  settings(): Promise<PersonalisationSettings>;
  setLearning(learning: boolean): Promise<void>;
  /** How strongly the profile shapes the sound; resolves with the bias to play now. */
  setStrength(mode: ModeId, strength: number): Promise<PreferenceBias>;
  /** Personalisation on or off; resolves with the bias to play now. */
  setApplied(mode: ModeId, applied: boolean): Promise<PreferenceBias>;
  /** Delete one Mode's personal data; resolves with the bias to play now (the designed sound). */
  resetMode(mode: ModeId): Promise<PreferenceBias>;
  /** Forget what was learned, keeping history and favourites; resolves with the bias now. */
  resetProfile(mode: ModeId): Promise<PreferenceBias>;
  /** Delete all personal data and settings; the session playing is no longer recorded. */
  resetAll(mode: ModeId): Promise<PreferenceBias>;
  /** All personal data as a readable JSON file's text, and a file name for it. */
  exportData(): Promise<{ name: string; text: string }>;
  /** Check an import file without changing anything. */
  checkImport(text: string): Promise<ImportCheck>;
  /** Replace all personal data with the file's (after the listener confirmed); the interface's
   * settings ride in the same transaction when the file carries them. */
  importData(text: string, preferences?: unknown): Promise<ImportCheck>;
}

const isPreferenceDimension = (id: string): id is PreferenceDimension =>
  (PREFERENCE_DIMENSIONS as readonly string[]).includes(id);

export function createPersonalisationHost(
  open: () => Promise<Personalisation>,
  now: () => number = () => Date.now(),
): PersonalisationHost {
  let ready: Promise<Personalisation> | null = null;
  let liveSession: { id: string; mode: ModeId } | null = null;
  let lastApplied = 0;
  let pending: ReturnType<typeof setTimeout> | null = null;
  const drags = new Map<
    MacroId,
    {
      from: number;
      to: number;
      /** The session the drag started in: a late settle must not land in the next one. */
      sessionId: string;
      timer: ReturnType<typeof setTimeout>;
    }
  >();

  const facade = (): Promise<Personalisation> => (ready ??= open());

  async function scheduleReapply(
    personalisation: Personalisation,
    mode: ModeId,
    apply: Apply,
  ): Promise<void> {
    const reapply = async () => {
      pending = null;
      lastApplied = now();
      apply(await personalisation.bias(mode));
    };
    const wait = lastApplied + REAPPLY_INTERVAL_MS - now();
    if (pending) clearTimeout(pending);
    if (wait <= 0) await reapply();
    else pending = setTimeout(() => void reapply(), wait);
  }

  /** An explicit change, heard at once: the re-application clock restarts. */
  async function appliedNow(mode: ModeId): Promise<PreferenceBias> {
    lastApplied = now();
    return (await facade()).bias(mode);
  }

  const session: PersonalisationSession = {
    async start(mode, preset = null) {
      const personalisation = await facade();
      if (liveSession) await personalisation.endSession(liveSession.id, 'user-stop');
      const started = await personalisation.startSession(mode, preset);
      liveSession = { id: started.id, mode };
      lastApplied = now();
      return started.bias;
    },
    async end(reason = 'user-stop', snapshot, at) {
      if (pending) clearTimeout(pending);
      pending = null;
      if (!liveSession) return null;
      const { id } = liveSession;
      // Clear the live session only once its record is durable: a pagehide save must be in the
      // store before `session.id()` says there is nothing playing, or history can miss the end.
      await (await facade()).endSession(id, reason, snapshot, at);
      if (liveSession?.id === id) liveSession = null;
      return id;
    },
    id: () => liveSession?.id ?? null,
    async touch() {
      if (liveSession) await (await facade()).touchSession(liveSession.id);
    },
    rateSession: async (id, liked) => (await facade()).rateSession(id, liked),
    async rate(snapshot, liked, sessionId) {
      await (await facade()).rate(snapshot, liked, sessionId ?? liveSession?.id);
    },
    async recordFeedback(mode, dimension, direction, apply) {
      const personalisation = await facade();
      await personalisation.recordFeedback(mode, dimension, direction, liveSession?.id);
      await scheduleReapply(personalisation, mode, apply);
    },
    async markTextureDistracting(mode, texture, apply) {
      const personalisation = await facade();
      await personalisation.recordTextureDistracting(mode, texture, liveSession?.id);
      await scheduleReapply(personalisation, mode, apply);
    },
    async setTextureBanned(mode, texture, banned) {
      await (await facade()).setTextureBanned(mode, texture, banned);
      return appliedNow(mode);
    },
    noteMacro(mode, id, from, to) {
      if (!liveSession || !isPreferenceDimension(id)) return;
      const dimension = id;
      const drag = drags.get(id);
      if (drag) clearTimeout(drag.timer);
      const start = drag?.from ?? from;
      // The drag belongs to the session it started in, even if it settles after the next one
      // begins (architecture review): capture it now, never read the live session in the timer.
      const sessionId = drag?.sessionId ?? liveSession.id;
      const timer = setTimeout(() => {
        drags.delete(id);
        if (to === start) return;
        void facade().then((personalisation) =>
          personalisation.recordAdjustment(mode, dimension, to > start ? 1 : -1, sessionId),
        );
      }, ADJUSTMENT_SETTLE_MS);
      drags.set(id, { from: start, to, sessionId, timer });
    },
    async exclude() {
      if (liveSession) await (await facade()).excludeSession(liveSession.id);
    },
  };

  return {
    open: facade,
    session,
    bias: async (mode) => (await facade()).bias(mode),
    preference: async (mode) => (await facade()).preference(mode),
    textures: async (mode) => (await facade()).textures(mode),
    history: async () => (await facade()).history(),
    deleteSession: async (id) => (await facade()).deleteSession(id),
    addFavourite: async (snapshot, details) => (await facade()).addFavourite(snapshot, details),
    renameFavourite: async (id, name) => (await facade()).renameFavourite(id, name),
    favourites: async () => (await facade()).favourites(),
    removeFavourite: async (id) => (await facade()).removeFavourite(id),
    profile: async (mode) => (await facade()).profile(mode),
    async undo(mode, dimension) {
      await (await facade()).undo(mode, dimension);
      return appliedNow(mode);
    },
    setLocked: async (mode, dimension, locked) =>
      (await facade()).setLocked(mode, dimension, locked),
    settings: async () => (await facade()).settings(),
    setLearning: async (learning) => (await facade()).setLearning(learning),
    async setApplied(mode, applied) {
      await (await facade()).setApplied(applied);
      return appliedNow(mode);
    },
    async setStrength(mode, strength) {
      await (await facade()).setStrength(strength);
      return appliedNow(mode);
    },
    async resetMode(mode) {
      await (await facade()).resetMode(mode);
      return appliedNow(mode);
    },
    async resetProfile(mode) {
      await (await facade()).resetProfile();
      return appliedNow(mode);
    },
    async resetAll(mode) {
      await (await facade()).resetAll();
      liveSession = null;
      return appliedNow(mode);
    },
    async exportData() {
      const document = await (await facade()).exportData();
      const day = new Date(document.exportedAt).toISOString().slice(0, 10);
      return { name: `aura-personal-data-${day}.json`, text: JSON.stringify(document, null, 2) };
    },
    checkImport: async (text) => (await facade()).checkImport(text),
    async importData(text, preferences) {
      const result = await (await facade()).importData(text, preferences);
      if (result.ok) liveSession = null;
      return result;
    },
  };
}
