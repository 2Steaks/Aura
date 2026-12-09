/**
 * Control clock (architecture §8, ADR 0007): wakes a few times a second on the *audio* clock
 * so generative code can schedule AudioParam automation ahead of time. A late tick delays a
 * decision, never a sound, because what is already scheduled plays on time.
 *
 * Two drivers behind one interface:
 * - Offline (`OfflineAudioContext`, detected by `startRendering`): `context.suspend(t)` at each
 *   tick, run the tick, `resume()`. The render waits for the tick, so offline renders get
 *   exactly the decisions in exactly the order the live app would, every time.
 * - Live: a silent `ConstantSourceNode` per tick whose `ended` event follows the audio clock
 *   (unlike `setTimeout`, it isn't throttled to once a minute in a background tab, and it
 *   stops when the context is suspended, as the sound does).
 *
 * Generative code must not depend on *when* a tick runs, only on having run before its
 * schedule is due: compute values on a fixed time grid and schedule up to a horizon. Then a
 * tick that runs a little late (or, offline, one render quantum later because a test's own
 * suspend took its slot) changes nothing audible.
 */

export interface ControlClock {
  /**
   * Call `tick` on every clock tick from now on (first call: now), and return a function that
   * stops it. Every subscriber shares one tick chain: offline, two chains would compete for the
   * same suspend slot. A tick may return a promise (work it can't finish synchronously, such as
   * decoding audio): offline, the render waits for it before going on, so an offline render
   * hears exactly what a live one would have prepared in time; live, nothing waits.
   */
  every(tick: () => unknown): () => void;
  /** Stop ticking. Idempotent. */
  dispose(): void;
}

/**
 * Tick period: generative decisions are slow by design, and the budget is ≤ 4 Hz
 * (architecture §11). Every subscriber schedules far enough ahead to tolerate this.
 */
export const CONTROL_TICK_SECONDS = 2;

/** An `OfflineAudioContext` exposes `startRendering`; a live context doesn't. */
interface Suspendable {
  suspend(when: number): Promise<void>;
  resume(): Promise<void>;
  readonly length: number;
}

function offline(context: BaseAudioContext): Suspendable | null {
  return 'startRendering' in context ? (context as unknown as Suspendable) : null;
}

/** Offline suspends land on render-quantum boundaries. */
const RENDER_QUANTUM = 128;
/** A suspend slot already taken (e.g. by a test) is retried this many quanta later at most. */
const MAX_SLOT_RETRIES = 8;

export function createControlClock(context: BaseAudioContext): ControlClock {
  let disposed = false;
  let started = false;
  /** Current subscribers, in registration order; each may leave on its own. */
  const ticks = new Set<() => unknown>();
  /** Every tick, and what they are still waiting for (offline only waits). */
  const runTicks = (): Promise<unknown> | null => {
    if (disposed) return null;
    const pending = [...ticks].map((tick) => tick()).filter((each) => each instanceof Promise);
    return pending.length ? Promise.allSettled(pending) : null;
  };

  function startOffline(target: Suspendable): void {
    const quantum = RENDER_QUANTUM / context.sampleRate;
    const end = target.length / context.sampleRate;
    const schedule = (time: number, retries: number) => {
      if (disposed || time >= end) return;
      target.suspend(time).then(
        () => {
          let waiting: Promise<unknown> | null = null;
          try {
            waiting = runTicks();
            schedule(time + CONTROL_TICK_SECONDS, 0);
          } finally {
            if (waiting) void waiting.finally(() => target.resume());
            else void target.resume();
          }
        },
        // The slot is taken (one suspend per quantum, e.g. by a test's own) or has passed:
        // try the next quantum. Decisions sit on a fixed grid, so a moved tick changes nothing.
        () => {
          if (retries < MAX_SLOT_RETRIES) schedule(time + quantum, retries + 1);
        },
      );
    };
    // The first suspend goes one quantum in, so it can't take a slot a test registers before
    // rendering; every later one is registered during the render, after any test's.
    schedule(context.currentTime + quantum, 0);
  }

  function startLive(): void {
    const next = () => {
      if (disposed) return;
      const timer = new ConstantSourceNode(context, { offset: 0 });
      timer.onended = () => {
        timer.disconnect();
        runTicks();
        next();
      };
      const now = context.currentTime;
      timer.start(now);
      timer.stop(now + CONTROL_TICK_SECONDS);
    };
    next();
  }

  return {
    every(tick) {
      if (disposed) return () => {};
      ticks.add(tick);
      tick();
      if (!started) {
        started = true;
        const suspendable = offline(context);
        if (suspendable) startOffline(suspendable);
        else startLive();
      }
      return () => ticks.delete(tick);
    },
    dispose() {
      disposed = true;
      ticks.clear();
    },
  };
}
