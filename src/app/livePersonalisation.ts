/**
 * Thin adapter between the UI and the personalisation module (handoff 4): one store on this
 * device, opened on first use. A session opens when playback starts and closes when the
 * listener stops it; feedback is recorded in the session, and the Mode's bias is handed to the
 * engine through its facade. The UI never computes a bias itself.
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
import {
  createIndexedDbStore,
  createPersonalisation,
  type Favourite,
  type ImportCheck,
  type ModePreference,
  type ModeTexturePreference,
  type Personalisation,
  type PersonalisationSettings,
  type ProfileView,
  type SessionSummary,
} from '../personalisation/index.ts';

import { APP_VERSION } from './app-version.ts';

/** During a session, the bias changes audibly at most this often. */
export const REAPPLY_INTERVAL_MS = 60_000;

let ready: Promise<Personalisation> | null = null;
let session: { id: string; mode: ModeId } | null = null;
let lastApplied = 0;
let pending: ReturnType<typeof setTimeout> | null = null;

function personalisation(): Promise<Personalisation> {
  ready ??= createIndexedDbStore().then((store) =>
    createPersonalisation({ store, clock: () => Date.now(), appVersion: APP_VERSION }),
  );
  return ready;
}

/** The current bias for a Mode (all 0 for a new profile). */
export async function liveBias(mode: ModeId): Promise<PreferenceBias> {
  return (await personalisation()).bias(mode);
}

/** What the model concludes for a Mode (per dimension: lean, confidence, evidence). */
export async function livePreference(mode: ModeId): Promise<ModePreference> {
  return (await personalisation()).preference(mode);
}

/** Open a session (recovering any left open); resolves with the bias to apply now. */
export async function startLiveSession(mode: ModeId): Promise<PreferenceBias> {
  const facade = await personalisation();
  if (session) await facade.endSession(session.id, 'user-stop');
  const started = await facade.startSession(mode);
  session = { id: started.id, mode };
  lastApplied = Date.now();
  return started.bias;
}

/** The listener stopped playback. */
export async function endLiveSession(): Promise<void> {
  if (pending) clearTimeout(pending);
  pending = null;
  if (!session) return;
  const { id } = session;
  session = null;
  await (await personalisation()).endSession(id, 'user-stop');
}

/**
 * Record "less" or "more" of a dimension in the Mode playing. `apply` receives the new bias
 * now if it hasn't changed audibly for `REAPPLY_INTERVAL_MS`, otherwise when that has passed.
 */
export async function recordLiveFeedback(
  mode: ModeId,
  dimension: PreferenceDimension,
  direction: -1 | 1,
  apply: (bias: PreferenceBias) => void,
): Promise<void> {
  const facade = await personalisation();
  await facade.recordFeedback(mode, dimension, direction, session?.id);
  await scheduleReapply(facade, mode, apply);
}

/** "This texture is distracting" in the Mode playing; heard as other feedback is. */
export async function markLiveTextureDistracting(
  mode: ModeId,
  texture: TextureSource,
  apply: (bias: PreferenceBias) => void,
): Promise<void> {
  const facade = await personalisation();
  await facade.recordTextureDistracting(mode, texture, session?.id);
  await scheduleReapply(facade, mode, apply);
}

/** Ban or unban a texture in a Mode: an explicit choice, applied at once. */
export async function setLiveTextureBanned(
  mode: ModeId,
  texture: TextureSource,
  banned: boolean,
): Promise<PreferenceBias> {
  const facade = await personalisation();
  await facade.setTextureBanned(mode, texture, banned);
  lastApplied = Date.now();
  return facade.bias(mode);
}

/** Per texture in a Mode: weight, ban and evidence. */
export async function liveTextures(mode: ModeId): Promise<ModeTexturePreference> {
  return (await personalisation()).textures(mode);
}

async function scheduleReapply(
  facade: Personalisation,
  mode: ModeId,
  apply: (bias: PreferenceBias) => void,
): Promise<void> {
  const reapply = async () => {
    pending = null;
    lastApplied = Date.now();
    apply(await facade.bias(mode));
  };
  const wait = lastApplied + REAPPLY_INTERVAL_MS - Date.now();
  if (pending) clearTimeout(pending);
  if (wait <= 0) await reapply();
  else pending = setTimeout(() => void reapply(), wait);
}

/** The session history, newest first. */
export async function liveHistory(): Promise<readonly SessionSummary[]> {
  return (await personalisation()).history();
}

/** Delete a session and its influence. */
export async function deleteLiveSession(id: string): Promise<void> {
  await (await personalisation()).deleteSession(id);
}

/**
 * Like or dislike what is playing now. Learned at once, but deliberately not applied: a rating
 * never changes the sound at the moment of rating (it is heard from the next re-application).
 */
export async function rateLive(snapshot: EngineSnapshot, liked: boolean): Promise<void> {
  await (await personalisation()).rate(snapshot, liked, session?.id);
}

/** A drag settles this long after its last movement; then it counts as one adjustment. */
export const ADJUSTMENT_SETTLE_MS = 1500;
const drags = new Map<
  MacroId,
  { from: number; to: number; timer: ReturnType<typeof setTimeout> }
>();

const isPreferenceDimension = (id: string): id is PreferenceDimension =>
  (PREFERENCE_DIMENSIONS as readonly string[]).includes(id);

/**
 * The listener moved a macro from `from` to `to` during playback. One drag (however many
 * steps) becomes one adjustment once it settles, in the direction it ended up; macros that
 * are not preference dimensions (space, texture) are not learned from here.
 */
export function noteLiveMacro(mode: ModeId, id: MacroId, from: number, to: number): void {
  if (!session || !isPreferenceDimension(id)) return;
  const dimension = id;
  const drag = drags.get(id);
  if (drag) clearTimeout(drag.timer);
  const start = drag?.from ?? from;
  const timer = setTimeout(() => {
    drags.delete(id);
    if (to === start || !session) return;
    void personalisation().then((facade) =>
      facade.recordAdjustment(mode, dimension, to > start ? 1 : -1, session?.id),
    );
  }, ADJUSTMENT_SETTLE_MS);
  drags.set(id, { from: start, to, timer });
}

/** Save what is playing now as a favourite. */
export async function addLiveFavourite(snapshot: EngineSnapshot): Promise<Favourite> {
  return (await personalisation()).addFavourite(snapshot);
}

/** Every favourite, newest first. */
export async function liveFavourites(): Promise<readonly Favourite[]> {
  return (await personalisation()).favourites();
}

/** Remove a favourite (and the signal it gave). */
export async function removeLiveFavourite(id: string): Promise<void> {
  await (await personalisation()).removeFavourite(id);
}

/** The personal sound profile for a Mode, with explanations. */
export async function liveProfile(mode: ModeId): Promise<ProfileView> {
  return (await personalisation()).profile(mode);
}

/** Undo a dimension's learned bias in a Mode: an explicit correction, applied at once. */
export async function undoLive(
  mode: ModeId,
  dimension: PreferenceDimension,
): Promise<PreferenceBias> {
  const facade = await personalisation();
  await facade.undo(mode, dimension);
  lastApplied = Date.now();
  return facade.bias(mode);
}

/** Lock or unlock a dimension in a Mode (the bias itself doesn't change). */
export async function setLiveLocked(
  mode: ModeId,
  dimension: PreferenceDimension,
  locked: boolean,
): Promise<void> {
  await (await personalisation()).setLocked(mode, dimension, locked);
}

/** The learning controls. */
export async function liveSettings(): Promise<PersonalisationSettings> {
  return (await personalisation()).settings();
}

export async function setLiveLearning(learning: boolean): Promise<void> {
  await (await personalisation()).setLearning(learning);
}

/** Personalisation on or off; resolves with the bias to play now. */
export async function setLiveApplied(mode: ModeId, applied: boolean): Promise<PreferenceBias> {
  const facade = await personalisation();
  await facade.setApplied(applied);
  lastApplied = Date.now();
  return facade.bias(mode);
}

/** "Don't learn from this session", for the session playing. */
export async function excludeLiveSession(): Promise<void> {
  if (session) await (await personalisation()).excludeSession(session.id);
}

/** Delete one Mode's personal data; resolves with the bias to play now (the designed sound). */
export async function resetLiveMode(mode: ModeId): Promise<PreferenceBias> {
  const facade = await personalisation();
  await facade.resetMode(mode);
  lastApplied = Date.now();
  return facade.bias(mode);
}

/** Delete all personal data and settings; the session playing is no longer recorded. */
export async function resetLiveAll(mode: ModeId): Promise<PreferenceBias> {
  const facade = await personalisation();
  await facade.resetAll();
  session = null;
  lastApplied = Date.now();
  return facade.bias(mode);
}

/** All personal data as a readable JSON file's text, and a file name for it. */
export async function exportLiveData(): Promise<{ name: string; text: string }> {
  const document = await (await personalisation()).exportData();
  const day = new Date(document.exportedAt).toISOString().slice(0, 10);
  return { name: `aura-personal-data-${day}.json`, text: JSON.stringify(document, null, 2) };
}

/** Check an import file without changing anything. */
export async function checkLiveImport(text: string): Promise<ImportCheck> {
  return (await personalisation()).checkImport(text);
}

/** Replace all personal data with the file's (after the listener confirmed). */
export async function importLiveData(text: string): Promise<ImportCheck> {
  const result = await (await personalisation()).importData(text);
  if (result.ok) session = null;
  return result;
}
