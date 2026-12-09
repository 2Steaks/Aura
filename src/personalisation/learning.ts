/**
 * The Personal sound profile's one fold (architecture review): a single snapshot of the stored
 * log, filtered once for what learning may read, projected once per Mode into every read the
 * facade serves. What the profile shows and what the engine applies are therefore the same
 * fold; an excluded session or an unlearned favourite can't count in one and not the other.
 *
 * The projection is pure: same log and time, same answers. The store and the clock stay in the
 * facade.
 */
import type { ModeId, PreferenceBias } from '../engine/index.ts';
import { anchorsFor, type Anchor, type Favourite } from './favourites.ts';
import type { SessionRecord, StoredEvent } from './events.ts';
import {
  biasFrom,
  modePreference,
  overridesFor,
  texturePreference,
  votesFrom,
  type ModePreference,
  type ModeTexturePreference,
  type Vote,
} from './model.ts';
import { profileView, type ProfileView } from './profile.ts';

/** Everything stored, and the parts of it learning may read. */
export interface LearningLog {
  /** Every stored event: undo, lock and bans are controls, not evidence, and always count. */
  readonly all: readonly StoredEvent[];
  /** The evidence events: those from a session not learned from are left out. */
  readonly events: readonly StoredEvent[];
  /** The sessions that count as votes. */
  readonly sessions: readonly SessionRecord[];
  /** The favourites that count as votes. */
  readonly favourites: readonly Favourite[];
}

/** Filter the stored records to what learning may read. */
export function learnableLog(
  events: readonly StoredEvent[],
  sessions: readonly SessionRecord[],
  favourites: readonly Favourite[],
): LearningLog {
  const unlearned = new Set(sessions.filter(({ learn }) => learn === false).map(({ id }) => id));
  return {
    all: events,
    events: events.filter(({ sessionId }) => sessionId === undefined || !unlearned.has(sessionId)),
    sessions: sessions.filter(({ learn }) => learn !== false),
    favourites: favourites.filter(({ signal }) => signal !== false),
  };
}

/** What the model concludes for one Mode from one log: every read in one place. */
export interface ModeLearning {
  readonly votes: readonly Vote[];
  readonly preference: ModePreference;
  readonly textures: ModeTexturePreference;
  readonly anchors: readonly Anchor[];
}

/** Fold the log for one Mode at `now`. */
export function modeLearning(log: LearningLog, mode: ModeId, now: number): ModeLearning {
  const votes = votesFrom(log.events, log.sessions, log.favourites);
  return {
    votes,
    preference: modePreference(votes, mode, now, overridesFor(log.all, mode, now)),
    textures: texturePreference(log.events, mode, now, log.favourites),
    anchors: anchorsFor(log.events, log.favourites, mode),
  };
}

/** The bias the Mode's learning gives, at full strength (the facade scales it). */
export function biasFromLearning(learning: ModeLearning): PreferenceBias {
  return biasFrom(learning.preference, learning.textures);
}

/** The profile as the listener reads it, from the same fold as the bias. */
export function modeProfile(log: LearningLog, mode: ModeId, now: number): ProfileView {
  const learning = modeLearning(log, mode, now);
  return profileView(
    learning.votes,
    overridesFor(log.all, mode, now),
    learning.preference,
    mode,
    now,
  );
}
