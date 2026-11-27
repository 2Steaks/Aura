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
  /** Call `tick` every `periodSeconds` of audio time from now (first call: now). */
  every(periodSeconds: number, tick: () => void): void;
  /** Stop ticking. Idempotent. */
  dispose(): void;
}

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
  const suspendable = offline(context);

  function offlineEvery(target: Suspendable, period: number, tick: () => void): void {
    const quantum = RENDER_QUANTUM / context.sampleRate;
    const end = target.length / context.sampleRate;
    const schedule = (time: number, retries: number) => {
      if (disposed || time >= end) return;
      target.suspend(time).then(
        () => {
          try {
            if (!disposed) tick();
            schedule(time + period, 0);
          } finally {
            void target.resume();
          }
        },
        // The slot is taken (one suspend per quantum) or already passed: try the next one.
        () => {
          if (retries < MAX_SLOT_RETRIES) schedule(time + quantum, retries + 1);
        },
      );
    };
    tick();
    // The first suspend goes one quantum in, so it can't take a slot a test registers before
    // rendering; every later one is registered during the render, after any test's, and moves
    // to the next free quantum if its slot is taken.
    schedule(context.currentTime + quantum, 0);
  }

  function liveEvery(period: number, tick: () => void): void {
    const next = () => {
      if (disposed) return;
      const timer = new ConstantSourceNode(context, { offset: 0 });
      timer.onended = () => {
        timer.disconnect();
        if (disposed) return;
        tick();
        next();
      };
      const now = context.currentTime;
      timer.start(now);
      timer.stop(now + period);
    };
    tick();
    next();
  }

  return {
    every(periodSeconds, tick) {
      if (disposed) return;
      if (suspendable) offlineEvery(suspendable, periodSeconds, tick);
      else liveEvery(periodSeconds, tick);
    },
    dispose() {
      disposed = true;
    },
  };
}
