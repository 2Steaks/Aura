---
Status: accepted
---

# An event-sourced, explainable weighted preference model, not machine learning

Personalisation learns from a stored log of the listener's own signals: directional feedback, control adjustments, ratings, favourites and sessions. The personal sound profile is a pure, deterministic fold over that log at a given clock time. Each signal is a signed, weighted vote on the preference dimensions it touches. Votes decay with a documented half-life, confidence grows with consistent evidence and shrinks with contradiction, and every weight, cap and half-life is a named constant.

## Context

The brief asks AURA to learn which sound characteristics a listener prefers, locally, with no cloud profiling and no mandatory AI API, and with the listener able to inspect, export and reset their data. The evidence is sparse (dozens of events a week), noisy (a session left running isn't a vote) and personal.

## Decision

- **Events are the source of truth.** The profile is derived, never stored as the only copy. Undo is an override event, deleting a session removes its events, reset deletes data, and import recomputes the profile from the imported events.
- **A weighted vote, not a learned model.** Every number that shapes learning is visible and documented, and every learned preference can be explained in plain language from the evidence behind it ("Less movement in Sleep, based on 5 ratings and 3 adjustments over the last 3 weeks").
- **A new profile is a zero bias**, exactly the designed sound.

## Consequences

- Tests can assert behaviour exactly: the same log and clock give the same bias.
- It can't discover non-obvious correlations. With this little data, nothing could do that reliably, and an unexplainable change in a designed sound would be worse than none.
- Constants are tuned by listening over real multi-day use, not fitted.
- Ticket 01 ships the tracer (a bounded sum of directional taps). Ticket 03 replaces the fold with the full evidence model behind the same facade.

## Alternatives considered

- **On-device machine learning** (embeddings, bandits, collaborative filtering): opaque, data-hungry, harder to test, and impossible to explain per preference.
- **A stored mutable profile** (adjust numbers in place): undo, deletion and import become approximate, and a bug corrupts the only copy.
