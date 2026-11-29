/**
 * The personalisation engine's facade (handoff 4): records what the listener tells AURA and how
 * they listen, and turns it into a preference bias per Mode. No React, DOM or Web Audio: it is
 * created with an injected store and clock, and every query is a pure fold over the stored
 * events and sessions at the clock's time, so the same log and time always give the same result.
 *
 * The fold is the evidence model (`model.ts`): weighted votes that decay, with confidence from
 * volume and agreement and a gentle carry-over between Modes.
 */
import {
  MODE_IDS,
  NEUTRAL_PREFERENCE,
  type EngineSnapshot,
  type ModeId,
  type PerDimension,
  type PreferenceBias,
  type PreferenceDimension,
  type TextureSource,
} from '../engine/index.ts';
import {
  anchorsFor,
  cleanName,
  visit,
  visitFor,
  type Anchor,
  type Favourite,
  type FavouriteDetails,
} from './favourites.ts';
import { fingerprintOf, type SoundscapeFingerprint } from './fingerprint.ts';
import {
  INFLUENCE,
  type PersonalisationEvent,
  type PersonalisationSettings,
  type SessionEndReason,
  type SessionRecord,
  type StoredEvent,
} from './events.ts';
import { profileView, type ProfileView } from './profile.ts';
import {
  EXPORT_FORMAT,
  readImport,
  SCHEMA_VERSION,
  type ExportDocument,
  type ImportCheck,
} from './transfer.ts';
import {
  biasFrom,
  modePreference,
  overridesFor,
  texturePreference,
  votesFrom,
  type ModePreference,
  type ModeTexturePreference,
} from './model.ts';
import type { PersonalisationStore } from './store.ts';

export interface PersonalisationOptions {
  readonly store: PersonalisationStore;
  /** Wall-clock time, ms since the epoch. Injected so decay and sessions are testable. */
  readonly clock: () => number;
  /** Written into exports, so a file says which version of AURA made it. */
  readonly appVersion?: string;
}

/** A session as the history shows it. */
export interface SessionSummary extends SessionRecord {
  /** Listening time, ms; null while the session is open. */
  readonly durationMs: number | null;
  /** Feedback given during the session. */
  readonly feedbackCount: number;
  /** The latest like (true) or dislike (false) given in or for the session, or null. */
  readonly rating: boolean | null;
}

export interface Personalisation {
  /** The listener asked for less (−1) or more (+1) of a dimension, in a session if given. */
  recordFeedback(
    mode: ModeId,
    dimension: PreferenceDimension,
    direction: -1 | 1,
    sessionId?: string,
  ): Promise<void>;
  /**
   * The listener moved a preference macro during playback: an implicit vote on that dimension,
   * weaker than a directional tap; repeated adjustments add up.
   */
  recordAdjustment(
    mode: ModeId,
    dimension: PreferenceDimension,
    direction: -1 | 1,
    sessionId?: string,
  ): Promise<void>;
  /**
   * Like or dislike what is playing now, from the engine's snapshot. Stores its fingerprint
   * and votes along it. Learned at once, but the caller should not re-apply the bias because
   * of it: a rating never changes the sound at the moment of rating.
   */
  rate(
    snapshot: EngineSnapshot,
    liked: boolean,
    sessionId?: string,
  ): Promise<SoundscapeFingerprint>;
  /** The listener found a texture distracting in a Mode: it becomes steadily rarer there. */
  recordTextureDistracting(mode: ModeId, texture: TextureSource, sessionId?: string): Promise<void>;
  /** Ban a texture in a Mode outright (it never plays there), or lift the ban. */
  setTextureBanned(mode: ModeId, texture: TextureSource, banned: boolean): Promise<void>;
  /** Per texture source in a Mode: weight, whether banned, and the evidence behind it. */
  textures(mode: ModeId): Promise<ModeTexturePreference>;
  /** The listener chose a Mode. Kept for history; choosing a Mode is not a preference vote. */
  recordModeSelected(mode: ModeId): Promise<void>;
  /**
   * A session begins: first any session left open (a closed tab, a crash) is recovered as
   * ended unexpectedly, which never counts against anything. Resolves with the new session's
   * id and the bias to apply now; the record notes the lean the listener is about to hear.
   */
  startSession(
    mode: ModeId,
    preset?: string | null,
  ): Promise<{ readonly id: string; readonly bias: PreferenceBias }>;
  /**
   * A session ends, and why; with `snapshot`, what was audible at the end is kept so it can be
   * rated later. Unknown or already-ended sessions are ignored.
   */
  endSession(
    id: string,
    reason: SessionEndReason,
    snapshot?: EngineSnapshot,
    /** When it really ended, if earlier than now (a sleep timer that ran out while frozen). */
    at?: number,
  ): Promise<void>;
  /** Checkpoint: the app is still playing this session, so its length survives a killed page. */
  touchSession(id: string): Promise<void>;
  /**
   * Like or dislike a past session, as heard at its end. False (nothing recorded) when the
   * session is unknown or didn't keep what was audible.
   */
  rateSession(id: string, liked: boolean): Promise<boolean>;
  /** Close any session left open as ended unexpectedly. */
  recoverSessions(): Promise<void>;
  /** Every session, newest first, with its length and how much feedback it had. */
  history(): Promise<readonly SessionSummary[]>;
  /** Delete a session and everything recorded in it: as if it had never happened. */
  deleteSession(id: string): Promise<void>;
  /**
   * Save what is playing now as a favourite, from the engine's snapshot: its fingerprint and
   * the state that made it. Saving counts as a positive signal; removing it removes the signal.
   */
  addFavourite(snapshot: EngineSnapshot, details?: FavouriteDetails): Promise<Favourite>;
  /** Rename a favourite (an empty name clears it). Unknown ids are ignored. */
  renameFavourite(id: string, name: string): Promise<void>;
  removeFavourite(id: string): Promise<void>;
  /** Every favourite, newest first. */
  favourites(): Promise<readonly Favourite[]>;
  /** The anchors for a Mode: highly rated states a session occasionally visits. */
  anchors(mode: ModeId): Promise<readonly Anchor[]>;
  /**
   * The personal sound profile for a Mode: per dimension, the direction, confidence, whether
   * locked, the evidence by kind and since when, and a plain-language explanation.
   */
  profile(mode: ModeId): Promise<ProfileView>;
  /**
   * Undo what has been learned for one dimension in a Mode, up to now: its bias returns to the
   * designed sound, and later feedback learns afresh.
   */
  undo(mode: ModeId, dimension: PreferenceDimension): Promise<void>;
  /** Lock a dimension at its current bias (new feedback is not learned), or unlock it. */
  setLocked(mode: ModeId, dimension: PreferenceDimension, locked: boolean): Promise<void>;
  /** Everything stored, as one readable document (with each Mode's profile, for reading). */
  exportData(): Promise<ExportDocument>;
  /** Check a file completely, changing nothing: a summary to confirm, or a clear reason. */
  checkImport(text: string): ImportCheck;
  /**
   * Replace all personal data with a file's, atomically, after the caller has confirmed. The
   * profile is recomputed from the imported events. On any failure nothing changes, and the
   * result says why.
   */
  importData(text: string): Promise<ImportCheck>;
  /** The learning controls. */
  settings(): Promise<PersonalisationSettings>;
  /** Learning off: new signals aren't recorded (sessions are, unlearned); the bias still plays. */
  setLearning(learning: boolean): Promise<void>;
  /** Personalisation off: the designed sound plays; the profile is kept. */
  setApplied(applied: boolean): Promise<void>;
  /** How strongly the profile shapes the sound, clamped to `INFLUENCE`. */
  setStrength(strength: number): Promise<void>;
  /** "Don't learn from this session": its signals and its own votes never count. */
  excludeSession(id: string): Promise<void>;
  /** Delete one Mode's signals, sessions and favourites. */
  resetMode(mode: ModeId): Promise<void>;
  /** Delete everything: signals, sessions, favourites and settings. */
  resetAll(): Promise<void>;
  /**
   * Forget what was learned, keeping history and favourites (handoff 6): every signal is
   * deleted, and past sessions and favourites stop counting as evidence. The learning settings
   * and the interface's preferences stay. One transaction: all of it, or nothing.
   */
  resetProfile(): Promise<void>;
  /** The preference bias for a Mode now: all 0 for a new profile (the designed sound). */
  bias(mode: ModeId): Promise<PreferenceBias>;
  /** What the model concludes for a Mode now, per dimension: lean, confidence, evidence. */
  preference(mode: ModeId): Promise<ModePreference>;
}

export function createPersonalisation({
  store,
  clock,
  appVersion = 'unknown',
}: PersonalisationOptions): Personalisation {
  /**
   * What learning reads (ticket 09): every record except those from sessions not learned
   * from, and favourites saved with learning off. Undo, lock and bans are controls, not
   * signals, so they always count.
   */
  async function learnable() {
    const [events, sessions, favourites] = [
      await store.events(),
      await store.sessions(),
      await store.favourites(),
    ];
    const unlearned = new Set(sessions.filter(({ learn }) => learn === false).map(({ id }) => id));
    return {
      all: events,
      events: events.filter(
        ({ sessionId }) => sessionId === undefined || !unlearned.has(sessionId),
      ),
      sessions: sessions.filter(({ learn }) => learn !== false),
      favourites: favourites.filter(({ signal }) => signal !== false),
    };
  }
  const votes = async () => {
    const log = await learnable();
    return votesFrom(log.events, log.sessions, log.favourites);
  };
  const preference = async (mode: ModeId) =>
    modePreference(await votes(), mode, clock(), overridesFor(await store.events(), mode, clock()));

  /** The bias learning gives, whether or not personalisation is applied. */
  const learnedBias = async (mode: ModeId) => {
    const log = await learnable();
    return biasFrom(
      await preference(mode),
      texturePreference(log.events, mode, clock(), log.favourites),
    );
  };
  /**
   * The bias to play: the learned one at the listener's strength, or the designed sound when
   * personalisation is off.
   */
  const biasFor = async (mode: ModeId) => {
    const { applied, strength } = await store.settings();
    return applied ? scaleBias(await learnedBias(mode), strength ?? 1) : NEUTRAL_PREFERENCE;
  };
  const anchors = async (mode: ModeId) => {
    const log = await learnable();
    return anchorsFor(log.events, log.favourites, mode);
  };
  /** Append a signal, unless learning is off. */
  const signal = async (event: PersonalisationEvent) => {
    if ((await store.settings()).learning) await store.append(event);
  };

  /** Close open sessions as `unexpected`, ending them at their last recorded moment. */
  async function recover(): Promise<void> {
    const [sessions, events] = [await store.sessions(), await store.events()];
    for (const session of sessions) {
      if (session.endedAt !== undefined) continue;
      await store.putSession({
        ...session,
        endedAt: lastMoment(session, events),
        endReason: 'unexpected',
      });
    }
  }

  return {
    async recordFeedback(mode, dimension, direction, sessionId) {
      const at = clock();
      await signal(
        sessionId === undefined
          ? { type: 'directional', mode, dimension, direction, at }
          : { type: 'directional', mode, dimension, direction, at, sessionId },
      );
    },
    async recordAdjustment(mode, dimension, direction, sessionId) {
      const at = clock();
      await signal(
        sessionId === undefined
          ? { type: 'adjustment', mode, dimension, direction, at }
          : { type: 'adjustment', mode, dimension, direction, at, sessionId },
      );
    },
    async rate(snapshot, liked, sessionId) {
      const fingerprint = fingerprintOf(snapshot);
      const at = clock();
      const { mode } = fingerprint;
      await signal(
        sessionId === undefined
          ? { type: 'rating', mode, liked, fingerprint, at }
          : { type: 'rating', mode, liked, fingerprint, at, sessionId },
      );
      return fingerprint;
    },
    async recordTextureDistracting(mode, texture, sessionId) {
      const at = clock();
      await signal(
        sessionId === undefined
          ? { type: 'texture-distracting', mode, texture, at }
          : { type: 'texture-distracting', mode, texture, at, sessionId },
      );
    },
    async setTextureBanned(mode, texture, banned) {
      // Not tied to a session: deleting a session never lifts or re-imposes a ban.
      await store.append({ type: 'texture-ban', mode, texture, banned, at: clock() });
    },
    async textures(mode) {
      return texturePreference(await store.events(), mode, clock());
    },
    async recordModeSelected(mode) {
      await store.append({ type: 'mode-selected', mode, at: clock() });
    },
    async startSession(mode, preset = null) {
      await recover();
      const startedAt = clock();
      // Unique on this device: the start time, and how many sessions there have been.
      const id = `session-${startedAt}-${(await store.sessions()).length}`;
      // Occasionally a session begins by visiting an anchor (a state rated highly).
      const { learning, applied } = await store.settings();
      const learned = await biasFor(mode);
      const anchor = applied ? visitFor(id, await anchors(mode)) : null;
      const bias = anchor ? visit(learned, anchor) : learned;
      await store.putSession({ id, mode, startedAt, lean: bias.lean, learn: learning, preset });
      return { id, bias };
    },
    async endSession(id, reason, snapshot, at) {
      const session = (await store.sessions()).find((each) => each.id === id);
      if (!session || session.endedAt !== undefined) return;
      const endedAt = Math.max(session.startedAt, Math.min(clock(), at ?? Infinity));
      const ended = { ...session, endedAt, endReason: reason };
      await store.putSession(snapshot ? { ...ended, fingerprint: fingerprintOf(snapshot) } : ended);
    },
    async touchSession(id) {
      const session = (await store.sessions()).find((each) => each.id === id);
      if (!session || session.endedAt !== undefined) return;
      await store.putSession({ ...session, lastSeenAt: clock() });
    },
    async rateSession(id, liked) {
      const session = (await store.sessions()).find((each) => each.id === id);
      if (!session?.fingerprint) return false;
      const { fingerprint } = session;
      await signal({
        type: 'rating',
        mode: fingerprint.mode,
        liked,
        fingerprint,
        at: clock(),
        sessionId: id,
      });
      return true;
    },
    recoverSessions: recover,
    async history() {
      const [sessions, events] = [await store.sessions(), await store.events()];
      return sessions
        .map((session) => ({
          ...session,
          durationMs: session.endedAt === undefined ? null : session.endedAt - session.startedAt,
          feedbackCount: events.filter(
            (event) =>
              event.type !== 'mode-selected' &&
              event.type !== 'texture-ban' &&
              event.type !== 'undo' &&
              event.type !== 'lock' &&
              event.sessionId === session.id,
          ).length,
          rating:
            events.findLast(
              (event): event is Extract<StoredEvent, { type: 'rating' }> =>
                event.type === 'rating' && event.sessionId === session.id,
            )?.liked ?? null,
        }))
        .reverse();
    },
    deleteSession: (id) => store.deleteSession(id),
    async addFavourite(snapshot, details = {}) {
      const savedAt = clock();
      const name = details.name === undefined ? undefined : cleanName(details.name);
      const favourite: Favourite = {
        ...(name === undefined ? {} : { name }),
        ...(details.overrides ? { overrides: details.overrides } : {}),
        id: `favourite-${savedAt}-${(await store.favourites()).length}`,
        savedAt,
        mode: snapshot.mode,
        preset: snapshot.preset,
        fingerprint: fingerprintOf(snapshot),
        macros: snapshot.macros,
        bias: snapshot.preferenceBias,
        signal: (await store.settings()).learning,
      };
      await store.putFavourite(favourite);
      return favourite;
    },
    async renameFavourite(id, name) {
      const favourite = (await store.favourites()).find((each) => each.id === id);
      if (!favourite) return;
      const rest: Favourite = { ...favourite };
      delete (rest as { name?: string }).name;
      const clean = cleanName(name);
      await store.putFavourite(clean === undefined ? rest : { ...rest, name: clean });
    },
    removeFavourite: (id) => store.deleteFavourite(id),
    async favourites() {
      return [...(await store.favourites())].reverse();
    },
    anchors,
    async profile(mode) {
      const now = clock();
      const events = await store.events();
      return profileView(
        await votes(),
        overridesFor(events, mode, now),
        await preference(mode),
        mode,
        now,
      );
    },
    async exportData() {
      const profile: Record<string, string[]> = {};
      for (const mode of MODE_IDS) {
        const view = profileView(
          await votes(),
          overridesFor(await store.events(), mode, clock()),
          await preference(mode),
          mode,
          clock(),
        );
        profile[mode] = Object.values(view).map(({ explanation }) => explanation);
      }
      return {
        format: EXPORT_FORMAT,
        schemaVersion: SCHEMA_VERSION,
        exportedAt: clock(),
        appVersion,
        settings: await store.settings(),
        events: await store.events(),
        sessions: await store.sessions(),
        favourites: await store.favourites(),
        profile,
      };
    },
    checkImport: readImport,
    async importData(text) {
      const check = readImport(text);
      if (!check.ok) return check;
      try {
        await store.replaceAll(check.data);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return { ok: false, error: `The import failed and nothing was changed (${reason}).` };
      }
      return check;
    },
    settings: () => store.settings(),
    async setLearning(learning) {
      await store.putSettings({ ...(await store.settings()), learning });
    },
    async setApplied(applied) {
      await store.putSettings({ ...(await store.settings()), applied });
    },
    async setStrength(strength) {
      if (!Number.isFinite(strength)) return;
      const clamped = Math.min(INFLUENCE.max, Math.max(INFLUENCE.min, strength));
      await store.putSettings({ ...(await store.settings()), strength: clamped });
    },
    async excludeSession(id) {
      const session = (await store.sessions()).find((each) => each.id === id);
      if (session) await store.putSession({ ...session, learn: false });
    },
    resetMode: (mode) => store.deleteMode(mode),
    resetAll: () => store.deleteAll(),
    async resetProfile() {
      const [settings, sessions, favourites] = [
        await store.settings(),
        await store.sessions(),
        await store.favourites(),
      ];
      await store.replaceAll({
        settings,
        events: [],
        sessions: sessions.map((session) => ({ ...session, learn: false })),
        favourites: favourites.map((favourite) => ({ ...favourite, signal: false })),
      });
    },
    async undo(mode, dimension) {
      await store.append({ type: 'undo', mode, dimension, at: clock() });
    },
    async setLocked(mode, dimension, locked) {
      await store.append({ type: 'lock', mode, dimension, locked, at: clock() });
    },
    bias: biasFor,
    preference,
  };
}

/** The last moment a session is known to have been running: its last event, or its start. */
/**
 * A bias at `strength` (0–1): the lean and narrowing scaled, each texture weight moved that far
 * from the design (1) towards what was learned. A ban (0) is the listener's explicit choice and
 * stays whatever the strength.
 */
export function scaleBias(bias: PreferenceBias, strength: number): PreferenceBias {
  if (strength >= 1) return bias;
  const scale = (values: PerDimension) =>
    Object.fromEntries(
      Object.entries(values).map(([dimension, value]) => [dimension, value * strength]),
    ) as PerDimension;
  const textures = bias.textures
    ? Object.fromEntries(
        Object.entries(bias.textures).map(([texture, weight]) => [
          texture,
          weight === 0 ? 0 : 1 + ((weight ?? 1) - 1) * strength,
        ]),
      )
    : undefined;
  return {
    lean: scale(bias.lean),
    narrowing: scale(bias.narrowing),
    ...(textures ? { textures } : {}),
  };
}

function lastMoment(session: SessionRecord, events: readonly StoredEvent[]): number {
  let last = Math.max(session.startedAt, session.lastSeenAt ?? 0);
  for (const event of events) if (event.sessionId === session.id) last = Math.max(last, event.at);
  return last;
}
