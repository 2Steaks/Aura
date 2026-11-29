/**
 * What the space stage and the reverb's AudioWorklet processor agree on. Kept apart from the
 * processor file, which only runs inside the AudioWorkletGlobalScope.
 */
import type { ReverbRoom, ReverbVoicing } from './feedback-delay-reverb.ts';

export const REVERB_PROCESSOR_NAME = 'aura-reverb';

/** `processorOptions` for the reverb processor: its seeded voicing and its first room. */
export interface ReverbProcessorOptions {
  readonly voicing: ReverbVoicing;
  readonly room: ReverbRoom;
}

/** Messages to the processor: a new room (sent while silent), or the end of its life. */
export type ReverbMessage =
  { readonly type: 'room'; readonly room: ReverbRoom } | { readonly type: 'end' };
