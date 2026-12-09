/**
 * Bloom lifecycle, shared by every Layer built from Blooms (see the glossary): one start's
 * worth of sound that fades in, lives, and on stop fades out and releases itself. A start
 * during a fade-out reverses that Bloom's fade, so a Layer never sounds two Blooms at once,
 * except on purpose: a cross-fade into a new Soundscape (audio-engine ticket 09) fades the
 * current Bloom out while a new one, built from the new Soundscape, fades in.
 */
import { createFadeEnvelope, type FadeEnvelope } from '../fade-envelope.ts';

/**
 * A fade-out can be reversed until this close to its end. Closer than that, the sources'
 * scheduled stop may already be in the audio thread's hands, so the Bloom finishes and the
 * next one starts the moment it is silent: a wait of at most this long, and never an overlap.
 */
const REVIVE_MARGIN_SECONDS = 0.05;

/**
 * Stop time that un-schedules a stop: a later `stop()` call replaces an earlier one (Web Audio
 * spec, AudioScheduledSourceNode), and `stop()` takes no Infinity. Far beyond any session.
 */
/**
 * "Never" for a source's stop time: about 11.6 days from now. Firefox rejects stop times
 * beyond roughly 10⁶–10⁷ seconds (`Number.MAX_VALUE` once left a revived Bloom unable to start
 * there), so "never" is relative to now and comfortably inside every browser's range; it is
 * renewed every time a source is revived.
 */
export const neverFrom = (context: BaseAudioContext) => context.currentTime + 1e6;

/**
 * A cross-fade arriving while an earlier one is still fading out hurries that older Bloom to
 * silence over at most this long, so rapid switching never stacks up sounding Blooms: at most
 * the two cross-fading, plus ones finishing within this time.
 */
const HURRY_SECONDS = 1;

/** What a Layer's Bloom builder gets: where to connect, when to start, and its envelope. */
export interface BloomShell {
  /** The Bloom's fade envelope; connect the Bloom's output into `envelope.node`. */
  readonly envelope: FadeEnvelope;
  /** Context time the Bloom's sources must start at. */
  readonly startAt: number;
}

/** What a Layer's Bloom builder returns: everything to start, stop and release. */
export interface BloomGraph<C> {
  /** Every source; started at `startAt`, stopped when the fade-out ends. */
  readonly sources: readonly AudioScheduledSourceNode[];
  /** Every other node, disconnected once the sources have ended. */
  readonly nodes: readonly AudioNode[];
  /** Applies a control change to this Bloom (it keeps following them while fading out). */
  readonly controls: C;
  /**
   * For Blooms that start sources of their own after building (the pads' voices): called when
   * the Bloom is released, with the time it will be silent, so they stop then too…
   */
  readonly onRelease?: (silentAt: number) => void;
  /** …and when a fade-out is reversed, so they carry on. */
  readonly onRevive?: () => void;
  /**
   * Called once the Bloom is silent and its sources have ended, for work that outlives the
   * graph: a scheduled source detaches its clock tick here. Never called while a fade-out can
   * still be reversed.
   */
  readonly onSilent?: () => void;
}

export interface Bloom<C> {
  readonly controls: C;
  /** Context time at which a released Bloom is silent and stopped; Infinity while sounding. */
  readonly silentAt: number;
  /**
   * Fade to silence within `fadeSeconds` and then stop. A Bloom already fading out keeps its
   * fade if that ends sooner; otherwise the fade restarts, shorter, from the current level.
   */
  release(fadeSeconds: number): void;
  /** Fade out on the equal-power cross-fade curve over `seconds`, then stop (ticket 09). */
  crossfadeOut(seconds: number): void;
  /** Reverse a fade-out; false if too near its end (see `REVIVE_MARGIN_SECONDS`). */
  revive(): boolean;
  level(): number;
}

function startBloom<C>(
  context: BaseAudioContext,
  destination: AudioNode,
  startAt: number,
  build: (shell: BloomShell) => BloomGraph<C>,
  onSilent: () => void,
  /** Fade in on the cross-fade curve over this long, instead of the start fade-in. */
  crossfadeSeconds?: number,
): Bloom<C> {
  const envelope = createFadeEnvelope(context);
  envelope.node.connect(destination);
  const {
    sources,
    nodes,
    controls,
    onRelease,
    onRevive,
    onSilent: onSilentGraph,
  } = build({ envelope, startAt });
  for (const source of sources) source.start(startAt);
  if (crossfadeSeconds === undefined) envelope.fadeIn(startAt);
  else envelope.crossfade(1, startAt, crossfadeSeconds);

  const [first] = sources;
  if (first) {
    first.onended = () => {
      for (const source of sources) source.disconnect();
      for (const node of nodes) node.disconnect();
      envelope.node.disconnect();
      onSilentGraph?.();
      onSilent();
    };
  }

  let silentAt = Infinity;
  return {
    controls,
    get silentAt() {
      return silentAt;
    },
    release(fadeSeconds) {
      if (context.currentTime + fadeSeconds >= silentAt) return;
      silentAt = envelope.fadeOut(fadeSeconds);
      // A later stop() call replaces an earlier one, so a shorter release stops sooner.
      for (const source of sources) source.stop(silentAt);
      onRelease?.(silentAt);
    },
    crossfadeOut(seconds) {
      if (context.currentTime + seconds >= silentAt) return;
      silentAt = envelope.crossfade(0, context.currentTime, seconds);
      for (const source of sources) source.stop(silentAt);
      onRelease?.(silentAt);
    },
    revive() {
      if (silentAt === Infinity) return true;
      if (context.currentTime + REVIVE_MARGIN_SECONDS >= silentAt) return false;
      silentAt = Infinity;
      envelope.fadeIn();
      for (const source of sources) source.stop(neverFrom(context));
      onRevive?.();
      return true;
    },
    level: () => envelope.level(),
  };
}

/** A Layer's Blooms over time: the start/stop/dispose half of the layer contract. */
export interface BloomLifecycle<C> {
  start(): void;
  stop(fadeSeconds: number): void;
  dispose(): void;
  activity(): number;
  /**
   * While playing, cross-fade over `seconds` into a new Bloom built now (so it reads the
   * newly loaded Soundscape): the current Bloom fades out as the new one fades in, both on
   * equal-power curves. Any older Bloom still fading is hurried out. No-op when not playing
   * (the next start builds from the new Soundscape anyway).
   */
  crossfade(seconds: number): void;
  /** Every Bloom still making sound (the current one, and one finishing silently). */
  readonly live: ReadonlySet<Bloom<C>>;
}

export function createBloomLifecycle<C>(
  context: BaseAudioContext,
  output: AudioNode,
  build: (shell: BloomShell) => BloomGraph<C>,
): BloomLifecycle<C> {
  /**
   * Every Bloom whose sources haven't ended. At most one is audible: a second exists only
   * for the moments between a Bloom's silence and its sources' `ended` event.
   */
  const live = new Set<Bloom<C>>();
  /** The latest Bloom, sounding or fading out, until it has gone silent. */
  let bloom: Bloom<C> | null = null;
  let playing = false;
  let disposed = false;

  return {
    live,
    start() {
      if (playing || disposed) return;
      playing = true;
      // A start during a fade-out turns that fade around rather than starting a second Bloom
      // alongside it: no doubled cost, and no second sound over the first.
      if (bloom?.revive()) return;
      // Otherwise a new Bloom, starting once any previous one is silent (at most
      // REVIVE_MARGIN_SECONDS from now), so two never sound together.
      const startAt = Math.max(context.currentTime, bloom?.silentAt ?? 0);
      const next = startBloom(context, output, startAt, build, () => {
        live.delete(next);
        if (bloom === next) bloom = null;
        if (disposed && live.size === 0) output.disconnect();
      });
      live.add(next);
      bloom = next;
    },
    stop(fadeSeconds) {
      if (!playing) return;
      playing = false;
      for (const each of live) each.release(fadeSeconds);
    },
    crossfade(seconds) {
      if (!playing || disposed) return;
      for (const each of live) if (each !== bloom) each.release(HURRY_SECONDS);
      bloom?.crossfadeOut(seconds);
      const next = startBloom(
        context,
        output,
        context.currentTime,
        build,
        () => {
          live.delete(next);
          if (bloom === next) bloom = null;
          if (disposed && live.size === 0) output.disconnect();
        },
        seconds,
      );
      live.add(next);
      bloom = next;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      // Blooms release themselves once their fade (scheduled by `stop`) has finished.
      if (live.size === 0) output.disconnect();
    },
    activity() {
      return bloom?.level() ?? 0;
    },
  };
}
