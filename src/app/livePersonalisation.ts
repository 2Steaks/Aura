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
import type { ModeId, PreferenceBias, PreferenceDimension } from '../engine/index.ts';
import {
  createIndexedDbStore,
  createPersonalisation,
  type ModePreference,
  type Personalisation,
  type SessionSummary,
} from '../personalisation/index.ts';

/** During a session, the bias changes audibly at most this often. */
export const REAPPLY_INTERVAL_MS = 60_000;

let ready: Promise<Personalisation> | null = null;
let session: { id: string; mode: ModeId } | null = null;
let lastApplied = 0;
let pending: ReturnType<typeof setTimeout> | null = null;

function personalisation(): Promise<Personalisation> {
  ready ??= createIndexedDbStore().then((store) =>
    createPersonalisation({ store, clock: () => Date.now() }),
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
