# Personalisation model

How AURA turns what the listener tells it into a preference, and why each number is what it is. The code is `src/personalisation/model.ts`; if this page and the code disagree, the code is right. Every value is a starting point, tuned by listening over real multi-day use and recorded in the development status when it changes. The decisions behind the model are in [ADR 0012](./adr/0012-event-sourced-explainable-preference-model.md) and [ADR 0013](./adr/0013-personalisation-bounded-by-mode-design.md).

## The fold

For one Mode and one preference dimension (intensity, movement, brightness, density), every stored signal is a signed vote. Its weight decays with age:

    weight = SIGNAL_WEIGHT × 0.5 ^ (age / HALF_LIFE)

With `for` and `against` the decayed votes each way, and `volume = for + against`:

| Quantity | Formula | Meaning |
| --- | --- | --- |
| agreement | `abs(for − against) / volume` | 1 when every vote agrees, 0 when they cancel |
| certainty | `1 − e^(−volume / EVIDENCE_SCALE)` | How much evidence there is |
| confidence | `agreement × certainty` | How sure AURA is |
| lean | `sign(for − against) × confidence × DIMENSION_CAP` | Direction × confidence × cap |

Then the global carry-over: the same fold over every Mode's votes adds `GLOBAL_CARRY × (1 − the Mode's own certainty)` of its lean and confidence. The lean is clamped to the cap.

The engine receives `lean`, and `narrowing = confidence` (how far the dimension's variation range closes, never below the exploration floor). It scales the lean by the Mode's own `personalisation.maxShift`. The profile is a pure function of the event log and the clock: the same log and time always give the same result, and events stamped after the clock's time don't count yet.

## Ratings, fingerprints and adjustments

A like or dislike stores a soundscape fingerprint from the engine's snapshot: Mode, Seed, each dimension's applied position (the listener's macro leaned by the preference, −1 to +1 from the designed centre), and the texture sources sounding with their levels. A like votes towards each dimension's position and a dislike away from it, weighted by distance. A rating is learned at once but never re-applied at the moment of rating, so rating never changes the sound under the listener. Moving a preference macro (intensity, movement, brightness, density) during a session counts as one adjustment per drag, once it has settled for 1.5 s, in the direction it ended up.

Strength, strongest first: directional feedback (1) > adjustment (0.6) > rating (0.4 × position) > long session (0.3) > short session (0.15).

## Textures

Each texture source (the noise colours pink, brown and air; the event kinds glint, grain and resonance) has a weight per Mode. "Distracting" votes against it at full strength. A rating votes for (like) or against (dislike) each texture its fingerprint heard, by level × 0.4. The texture's lean (agreement × certainty, as for the dimensions) moves its weight towards the floor or the ceiling:

| Constant | Value | Reasoning |
| --- | --- | --- |
| `TEXTURE_WEIGHT.floor` (engine) | 0.25 | A disliked texture becomes rare, never gone, so a Mode keeps the textures its character relies on. Ten "distracting" taps take it most of the way (to about 0.35). |
| `TEXTURE_WEIGHT.ceiling` (engine) | 1.5 | Liked textures can become half as common again, never dominant. |
| `SIGNAL_WEIGHTS.textureDistracting` | 1 | As explicit as a directional tap. |

A ban gives exactly 0 and is the only way a texture disappears. The latest ban or unban stands, and unbanning returns to the learned weight. Bans aren't tied to sessions: deleting a session never lifts or re-imposes one. Each Mode lists the textures a learned weight may touch (`personalisation.textures`); a ban applies to any texture, because it's the listener's explicit choice. In the engine, event weights take effect from the next cue, and noise colours from the noise Layer's next Bloom (the next start, or a transition).

## Favourites and anchors

A favourite keeps the fingerprint of what was playing and the state that made it: Mode, Preset, Seed, the listener's macros and the preference bias. Replaying creates an engine with the saved Seed and applies the rest through the facade before it starts, so it begins exactly as saved (tested: same fingerprint, same samples) and then evolves naturally. Saving a favourite votes along its fingerprint like a like, at weight 0.3 (and for its textures); removing it removes those votes.

An anchor is a liked or favourited state with enough support nearby (within 0.3 in the space of dimension positions): a favourite counts 2, a like 1, a dislike −1, and an anchor needs 3. That's a favourite liked once more, or three likes of much the same state. At most 3 anchors per Mode are kept, never two within 0.3. About one session in four, drawn from the session's id so the same history gives the same visits, starts by pulling the lean halfway towards an anchor (a position of ±0.5 maps to a full lean). The pull stays within −1…1 and the Mode's caps, and leaves the narrowing alone, so the exploration floor holds.

Why visit at the start of a session rather than drift within one: a drift during a session would have to be timed from the audio thread to stay deterministic, and the engine's macro glides are applied from the main thread. A visit at the start is exact and explainable ("this session began closer to a state you liked"), and the conductor still moves the session through its Scenes.

| Constant | Value |
| --- | --- |
| `SIGNAL_WEIGHTS.favourite` | 0.3 |
| `ANCHOR_RADIUS` | 0.3 |
| `ANCHOR_THRESHOLD` | 3 |
| `MAX_ANCHORS` | 3 |
| `ANCHOR_VISIT_EVERY` | 4 |
| `ANCHOR_PULL` | 0.5 |

## Profile view, undo and lock

For each Mode and dimension the profile shows the direction (none below a lean of 0.05), the confidence, whether it's locked, the counted signals by kind (taps, adjustments, ratings, favourites, sessions) and since when, and an explanation. For example: "Less movement in Sleep, based on 3 taps, 2 adjustments and 1 rating over the last 2 weeks (confidence 61%)." When a direction comes only from other Modes, it says "carried over from your other Modes". Wording describes sound only ("darker", "fewer voices and events"), never effects on the listener, and a test sweeps every explanation for claim words.

- **Undo** stores an override event. Every vote up to it, for that Mode and dimension, stops counting, including the carry-over from other Modes. The bias returns to the designed sound, and feedback afterwards learns afresh.
- **Lock** freezes the dimension at its value when locked: no new votes, no decay. Votes recorded while locked are ignored, also after unlocking. Undo and lock are ordered against votes by their position in the event log, so a lock in the same millisecond as a tap is still exact.

## Learning controls and reset

- **Learning off:** new signals (taps, adjustments, ratings, "distracting") aren't recorded. Sessions and favourites still are, marked as not learned from. Bans, undo and lock still work, because they're controls, not signals. The existing bias keeps playing.
- **Personalisation off:** every Mode plays exactly as designed (a neutral bias, and no anchor visits). The profile is kept and returns when switched back on.
- **"Don't learn from this session":** the session's events and its own length vote stop counting. It stays in the history.
- **Reset this Mode:** deletes that Mode's events, sessions and favourites in one transaction. Other Modes keep their own evidence; only the gentle carry-over from the reset Mode disappears.
- **Reset everything:** empties every store, settings included.

The two switches are stored in IndexedDB with the rest of the personal data: they are personalisation data, not UI preferences.

## Export and import

Export writes one readable JSON document: `format` (`aura-personal-data`), `schemaVersion` (1), `exportedAt`, `appVersion`, `settings`, and every event (with its id, which orders undo and lock), session and favourite. It also includes each Mode's profile explanations, for reading only.

Import checks the whole file before anything changes. Anything that isn't valid JSON, isn't AURA personal data, has no version or a newer one than this app reads, or has any invalid record is refused with a clear reason, and nothing changes. A valid file is summarised for the listener to confirm, then replaces all personal data in one IndexedDB transaction: if any write fails (a duplicate id, a full disk), the transaction aborts and the data from before is untouched. The profile is recomputed from the imported events, and the file's own profile text is ignored. Merging isn't supported. Nothing syncs: a file the listener moves is the only way data leaves the device.

## Sessions

A session record is written when playback starts and completed when it stops, with the lean in force at the start and how it ended. A session left open by a closed tab or a crash is closed as `unexpected` the next time a session starts, and never counts. Feedback given during a session belongs to it: deleting the session deletes that feedback, and the profile is then exactly what it would have been without the session.

A session's votes go to its Mode, on each dimension that was leaned when it started:

| Ending | Length | Vote |
| --- | --- | --- |
| Listener stop or sleep timer | ≥ 20 min | Confirms the lean (weight 0.3) |
| Listener stop | < 2 min | Against the lean (weight 0.15) |
| Anything else (sleep timer early, interruption, unexpected, or in between) | — | None |

## Constants

| Constant | Value | Reasoning |
| --- | --- | --- |
| `SIGNAL_WEIGHTS.directional` | 1 | Explicit "less/more" is the clearest signal the listener can give: the reference weight. Weights for the other signals come with their tickets (adjustments, ratings, favourites, sessions; weaker in that order). |
| `SIGNAL_WEIGHTS.adjustment` | 0.6 | Moving a macro during playback is a clear but implicit signal: the listener may be adjusting for the room or the moment, not stating a preference. Repeated adjustments add up, so a habit outweighs a single tweak. |
| `SIGNAL_WEIGHTS.rating` | 0.4 | A like or dislike says "this", not which part of it, so it votes on every dimension that sat away from the design, each weighted by how far (× the position, at most 1). It's weaker than an adjustment, which names its dimension. |
| `RATING_POSITION_THRESHOLD` | 0.1 | A rating votes only on dimensions that sat at least this far from the designed centre: liking the Mode as designed says nothing about which way to lean. |
| `SIGNAL_WEIGHTS.longSession` | 0.3 | A long session is a mild positive: a third of a tap. Session length is the noisiest signal (a forgotten tab, a phone call), so it's among the weakest. |
| `SIGNAL_WEIGHTS.shortSession` | 0.15 | A very short session the listener stopped is a weak negative: half a long session's weight, because stopping quickly has many causes besides disliking the sound. |
| `LONG_SESSION_MS` | 20 min | Long enough that staying is a choice, short enough to count ordinary focus or relax sessions. Only sessions the listener or the sleep timer ended count. |
| `SHORT_SESSION_MS` | 2 min | Under two minutes, stopping is plausibly "not this". Only sessions the listener stopped count; a sleep timer, an interruption or a closed tab never counts against a soundscape. |
| `SESSION_LEAN_THRESHOLD` | 0.1 | A session votes for or against the lean that was playing, on each dimension leaned at least this much. A session of the designed sound has no direction to confirm or reject. |
| `HALF_LIFE_MS` | 21 days | Tastes drift over weeks, not days. A preference expressed a month ago still counts for about 37%, and one from three months ago for about 5%, so a change of taste wins within a few weeks of new feedback without old evidence vanishing overnight. |
| `EVIDENCE_SCALE` | 5 votes | Certainty reaches 63% after five consistent taps and 86% after ten. One tap is 18% certain, which the Mode's cap (at most a quarter of a macro's travel by default) turns into a barely audible nudge: no single tap redesigns a Mode. |
| `DIMENSION_CAP` | 1 per dimension | The module's own ceiling. The Mode's `maxShift` is the real, per-Mode limit (sound design's data), so this stays at 1 unless listening shows a dimension should never reach its Mode's full cap. |
| `GLOBAL_CARRY` | 0.3 | A broad tendency (for example "less brightness" everywhere) carries to a Mode with no evidence of its own at under a third of its strength, and fades as that Mode gathers its own evidence. Personal taste often differs by Mode, so the Mode's own evidence always dominates. |
| `EXPLORATION_FLOOR` (engine) | 0.5 | However confident, a dimension's variation range keeps at least half its designed width: learning can make a Mode wander less, never stop it wandering. |

## Worked values (directional taps only, same day)

| Taps the same way | Certainty | Lean (before the Mode's cap) |
| --- | --- | --- |
| 1 | 0.18 | 0.18 |
| 3 | 0.45 | 0.45 |
| 5 | 0.63 | 0.63 |
| 10 | 0.86 | 0.86 |
| 4 one way, then 4 the other | 0.80 | 0 (agreement 0) |
| 5 taps, 21 days later | 0.39 | 0.39 |

## Influence strength (handoff 5)

The listener chooses how strongly the profile shapes the sound: Gentle (0.35), Balanced (0.65) or Full (1), stored as `strength` with the learning controls (0.25 to 1; older data reads as 1). It is applied when the bias is handed to the engine, never to the evidence: the lean and narrowing are multiplied by it, and each texture weight moves that fraction of the way from the design (1) to what was learned. A ban stays a ban at any strength, because it is an explicit choice rather than a learned tendency. The Mode's `personalisation.maxShift` caps apply after it as before, so strength can only reduce how far a Mode is moved.
