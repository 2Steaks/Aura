/**
 * Bloom lifecycle, shared by every Layer built from Blooms (see the glossary): one start's
 * worth of sound that fades in, lives, and on stop fades out and releases itself. A start
 * during a fade-out reverses that Bloom's fade, so a Layer never sounds two Blooms at once.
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
const NEVER = Number.MAX_VALUE;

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
): Bloom<C> {
  const envelope = createFadeEnvelope(context);
  envelope.node.connect(destination);
  const { sources, nodes, controls, onRelease, onRevive } = build({ envelope, startAt });
  for (const source of sources) source.start(startAt);
  envelope.fadeIn(startAt);

  const [first] = sources;
  if (first) {
    first.onended = () => {
      for (const source of sources) source.disconnect();
      for (const node of nodes) node.disconnect();
      envelope.node.disconnect();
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
    revive() {
      if (silentAt === Infinity) return true;
      if (context.currentTime + REVIVE_MARGIN_SECONDS >= silentAt) return false;
      silentAt = Infinity;
      envelope.fadeIn();
      for (const source of sources) source.stop(NEVER);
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
      bloom?.release(fadeSeconds);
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
