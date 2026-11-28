/**
 * The personal sound profile view (handoff 4, ticket 08): per Mode and dimension, what AURA
 * has learned, how sure it is, the evidence behind it, and a plain-language explanation. The
 * wording describes sound only ("less movement", "darker"), never what a sound supposedly does
 * to the listener.
 */
import { PREFERENCE_DIMENSIONS, type ModeId, type PreferenceDimension } from '../engine/index.ts';
import {
  counts,
  type DimensionOverrides,
  type ModePreference,
  type Vote,
  type VoteSource,
} from './model.ts';

/** Below this lean, a dimension is shown as having no learned direction. */
export const SHOWN_LEAN = 0.05;

export interface DimensionProfile {
  readonly dimension: PreferenceDimension;
  readonly direction: 'less' | 'more' | 'none';
  readonly lean: number;
  readonly confidence: number;
  readonly locked: boolean;
  /** Signals counted (after undo and lock), by kind, in this Mode. */
  readonly evidence: Readonly<Record<VoteSource, number>>;
  /** Earliest counted signal, or null when there is none. */
  readonly since: number | null;
  readonly explanation: string;
}

export type ProfileView = Readonly<Record<PreferenceDimension, DimensionProfile>>;

const MODE_NAMES: Readonly<Record<ModeId, string>> = {
  'deep-focus': 'Deep Focus',
  creative: 'Creative',
  relax: 'Relax',
  sleep: 'Sleep',
};

/** How each direction of each dimension sounds. */
const WORDS: Readonly<Record<PreferenceDimension, { less: string; more: string }>> = {
  intensity: { less: 'Softer, sparser sound', more: 'Fuller sound' },
  movement: { less: 'Less movement', more: 'More movement' },
  brightness: { less: 'Darker sound', more: 'Brighter sound' },
  density: { less: 'Fewer voices and events', more: 'More voices and events' },
};

const SIGNAL_NAMES: Readonly<Record<VoteSource, [string, string]>> = {
  directional: ['tap', 'taps'],
  adjustment: ['adjustment', 'adjustments'],
  rating: ['rating', 'ratings'],
  favourite: ['favourite', 'favourites'],
  session: ['session', 'sessions'],
};

const DAY = 24 * 60 * 60 * 1000;

function span(since: number, now: number): string {
  const days = Math.max(0, Math.round((now - since) / DAY));
  if (days < 1) return 'today';
  if (days < 14) return `over the last ${days} day${days === 1 ? '' : 's'}`;
  const weeks = Math.round(days / 7);
  if (weeks < 9) return `over the last ${weeks} weeks`;
  return `over the last ${Math.round(days / 30)} months`;
}

function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;
}

export function profileView(
  votes: readonly Vote[],
  overrides: Readonly<Record<PreferenceDimension, DimensionOverrides>>,
  preference: ModePreference,
  mode: ModeId,
  now: number,
): ProfileView {
  const result = {} as Record<PreferenceDimension, DimensionProfile>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    const rules = overrides[dimension];
    const own = votes.filter(
      (vote) =>
        vote.mode === mode && vote.dimension === dimension && vote.at <= now && counts(vote, rules),
    );
    const evidence: Record<VoteSource, number> = {
      directional: 0,
      adjustment: 0,
      rating: 0,
      favourite: 0,
      session: 0,
    };
    for (const vote of own) evidence[vote.source]++;
    const since = own.length > 0 ? Math.min(...own.map((vote) => vote.at)) : null;
    const { lean, confidence } = preference[dimension];
    const direction = lean <= -SHOWN_LEAN ? 'less' : lean >= SHOWN_LEAN ? 'more' : 'none';
    const locked = rules.lockedAt !== null;
    const where = MODE_NAMES[mode];
    let explanation: string;
    if (direction === 'none') {
      explanation = `No preference learned for ${dimension} in ${where} yet.`;
    } else {
      const parts = (Object.keys(evidence) as VoteSource[])
        .filter((source) => evidence[source] > 0)
        .map((source) => {
          const [one, many] = SIGNAL_NAMES[source];
          return `${evidence[source]} ${evidence[source] === 1 ? one : many}`;
        });
      const basis =
        parts.length > 0
          ? `, based on ${list(parts)}${since === null ? '' : ` ${span(since, now)}`}`
          : ', carried over from your other Modes';
      explanation = `${WORDS[dimension][direction]} in ${where}${basis} (confidence ${Math.round(confidence * 100)}%).`;
    }
    if (locked) explanation += ' Locked: new feedback is not learned until you unlock it.';
    result[dimension] = {
      dimension,
      direction,
      lean,
      confidence,
      locked,
      evidence,
      since,
      explanation,
    };
  }
  return result;
}
