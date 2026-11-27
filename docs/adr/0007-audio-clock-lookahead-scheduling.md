---
Status: accepted
---

# Generative scheduling on the audio clock, with look-ahead on a fixed grid

Slow generative values (the modulation bank's random walks and smoothed noise now; chord changes and texture events in tickets 06 and 07) are computed in JavaScript and scheduled as `AudioParam` automation ahead of time. The control clock (`src/engine/clock/control-clock.ts`) wakes on the **audio** clock:

- **Offline** (`OfflineAudioContext`): `context.suspend(t)` at each tick, run it, `resume()`. The render waits for the tick, so offline renders are deterministic and get exactly the decisions the live app would make. The first suspend sits one render quantum in. Every later one is registered during the render, after any a test registered beforehand, and moves to the next free quantum if its slot is taken.
- **Live**: a silent `ConstantSourceNode` per tick, whose `ended` event follows the audio clock. It isn't throttled like `setTimeout` in a background tab, and it pauses with the context.

The rule that makes this robust: **values live on a fixed time grid** (every 4 s from the engine's creation), are drawn from the seeded Random source in grid order, and are scheduled up to a 12 s horizon with linear ramps between points. The audible result depends only on the Seed and the grid, never on when a tick happens to run. A late tick, or one moved by a quantum, changes nothing.

## Considered options

- **`setTimeout`/`setInterval` live and offline**: offline renders run far faster than real time and ignore wall-clock timers, so decisions would land at random render positions and nothing would be reproducible. Live, background tabs throttle timers to once a minute after five minutes.
- **The `ended`-event timer offline too, with a long horizon**: works in practice because offline rendering rarely outruns a 12 s horizon. But "rarely" isn't a guarantee, and a single late callback would make one render differ from the next.
- **Precomputing whole sessions**: hours of automation events per parameter, and no way to react to a newly loaded Soundscape.
- **Per-frame updates from `requestAnimationFrame`**: the wrong clock (it stops when the screen is off), and zipper noise from discrete steps.

## Consequences

- The bank ticks every 2 s, well inside the 4 Hz budget (architecture §11). Each tick schedules at most a few grid points per source.
- Offline renders pause briefly every 2 s of audio. This is cheap, and covered by the long-render tests.
- Live, if the main thread stalls for longer than the horizon, the scheduled values simply hold their last point. That's a pause in evolution, never a click.
