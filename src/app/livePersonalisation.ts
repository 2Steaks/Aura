/**
 * Thin adapter between the UI and the personalisation module (handoff 4): one store on this
 * device, opened on first use. Feedback is recorded for the Mode playing, and the Mode's bias
 * is handed to the engine through its facade. The UI never computes a bias itself.
 */
import type { ModeId, PreferenceBias, PreferenceDimension } from '../engine/index.ts';
import {
  createIndexedDbStore,
  createPersonalisation,
  type ModePreference,
  type Personalisation,
} from '../personalisation/index.ts';

let ready: Promise<Personalisation> | null = null;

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

/** Record "less" or "more" of a dimension in a Mode; resolves with that Mode's new bias. */
export async function recordLiveFeedback(
  mode: ModeId,
  dimension: PreferenceDimension,
  direction: -1 | 1,
): Promise<PreferenceBias> {
  const facade = await personalisation();
  await facade.recordFeedback(mode, dimension, direction);
  return facade.bias(mode);
}

/** What the model concludes for a Mode (per dimension: lean, confidence, evidence). */
export async function livePreference(mode: ModeId): Promise<ModePreference> {
  return (await personalisation()).preference(mode);
}
