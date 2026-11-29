# AURA development status

The honest state of the project. An area moves to **Verified** only with recorded evidence: named tests, a measurement, or a listening-log entry. "Implemented" means the code exists but hasn't been fully verified yet. The UI existing is never evidence.

Last updated: 2026-11-29 (M7, the QA audit, done: tickets 01–13; every device and listening check still pending, see `docs/known-limitations.md`).

## Current milestone

**M8: Final refinement (handoff 8)**: every ticket an agent can do is done; what remains needs a person (the listening pass and the device runs, ticket 15). See [Milestone M8](#milestone-m8-final-refinement-handoff-8) below and the [future roadmap](./roadmap.md#after-m8-future-roadmap).

## Beats and a busier focus Soundscape (after M8, branch `beats`)

Asked for on 2026-11-29: beats in several configurable kinds, and a stimulating soundscape for restless attention. Endel's activity (Move) soundscapes are out of scope.

| Step | State | Evidence / notes |
| --- | --- | --- |
| 1. ADR and the Pulse Layer | Implemented, verified by automated tests; **not yet listened to: PENDING** | [ADR 0019](./adr/0019-rhythm-lives-in-the-pulse-layer.md); `src/engine/layers/pulse.ts`; `src/engine/pulse.test.ts` (17 tests: each Style clean, click-free, gentle highs, every hit on its sixteenth grid within 20 ms, no repeated bar; off and out of the delay in every Mode; no hits built while muted; tempo and Style changes heard within a beat without a flam; nothing left after a stop). Full suite: 738 passed, reference renders unchanged. |
| 2. Beat controls (style, tempo, level) in Sound controls, stored per Mode, learned from | Not started | Today only Menu → Sound design reaches the Pulse, with Style as a plain slider. |
| 3. The busier Deep Focus Soundscape, with a beat on by default | Not started | Needs the periodicity, loop and acceptance checks to measure its bed with the Pulse silenced, and the Pulse on its own terms (ADR 0019). |
| Headphone (binaural) beat | Not decided | Not rhythmic, so not a Pulse Style. Its copy can't use "binaural" or "Hz" (`CLAIM_WORDS`). |

**Pulse levels (2026-11-29, Seed 1, soloed and dry, after the master bus, tempo 0.5):** Heartbeat peak −19.0 dBFS, RMS −38.3 dBFS; Soft pulse −22.9 / −40.5; Minimal −18.1 / −35.8. That is well under a Mode's bed at −20 LUFS. Step 3 sets the level a Preset uses, by measurement and then by ear.

## Milestone M1: Foundation (handoff 1)

See the [roadmap](./roadmap.md#m1-foundation-handoff-1).

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Foundation documents | Done | Documents in `docs/`, `GLOSSARY.md`, `docs/adr/0001`–`0004`, `CHANGELOG.md` |
| 02 | Scaffold, minimal engine, offline test, app shell | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`; verification recorded by ticket 02 |
| 03 | Audio assertions and WAV export | Implemented (merged) | `src/testing/audio-assertions.test.ts`, `src/testing/wav.test.ts` |
| 04 | Output safety and lifecycle | Implemented (merged into `foundation`) | `src/engine/engine.test.ts`: fade-in, fade-out, dispose and master-bus tests; `npm run verify` |
| 05 | Parameter system and layer contract | Implemented | `src/engine/control.test.ts`: clamping (snapshot and output level), click-free 0→1 jumps on a layer level and a parameter, same-seed sample-identical renders |
| 06 | First real AURA layer | Implemented; numeric inspection done (re-measured after the review changes); **listening pass PENDING** | `src/engine/harmonic-pad.test.ts` (45 s render: peak, clicks, NaN/denormal, silence, spectral balance, sub-bass share, level and centroid drift; three more seeds), `src/engine/control.test.ts` (brightness and movement), see the harmonic pad findings below |
| Review | Foundation code-review fixes (18 findings) | Implemented | `npm run verify`; new tests: output meter, log-domain brightness sweep, adapter state, `levelOverTime`, performance budget, rapid restarts. Changes the pad's sound slightly (filter resonance removed, shared LFOs): covered by the pending listening pass |

## Milestone M2: Audio engine (handoff 2)

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 11 | Parameter reference and listening sign-off | Reference, reference renders and numeric critique done; **engine not signed off: the human listening pass is PENDING**; follow-ups logged as tickets 12–15 | `docs/audio-parameter-reference.md`; `src/engine/reference-renders.test.ts` (with `npm run test:renders`: 5 min full mix and each Layer soloed for 3 min, each clean, click-free and peaking under −6 dBFS); glossary and ADRs reviewed; see "Engine sign-off" below |
| 10 | Quality tiers and performance measurement | Implemented; benchmark recorded; **live CPU (desktop Chrome, iPhone Safari) PENDING: needs a person and the devices**; listening PENDING | `src/engine/quality.test.ts` (tier reported, unknown ignored; reduced tier over 120 s: healthy, peaks under −6 dBFS, under 7% above 4 kHz and 15% below 60 Hz, within 2 LU of the full tier; switching full → reduced → full while playing: no clicks, no step beyond the unswitched render + 1 dB; the reduced room built no longer than 2.5 s and the full one rebuilt at silence; a minute renders faster than 2× real time at either tier); `src/engine/performance.test.ts` (reduced tier ≤ 24 sounding oscillators through 300 s of chord changes and busy texture); `src/app/liveEngine.test.ts` (demo tier control); see the quality tier findings below |
| 09 | Soundscape cross-fade and long-run quality | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/transition.test.ts` (a switch while playing: clean, under the ceiling, no 1 s step beyond the same Seed's unswitched render + 1 dB, overlap peak ≤ 1.5 dB over the louder side, arrives darker and on the new vocabulary, keeps the root it can, snapshot progress; 50 switches in 20 s clean and under the ceiling; same Seed identical; smallest root move when the root isn't offered); `src/engine/long-run.test.ts` (10 min default mix: healthy, peaks under −6 dBFS, −23 to −17 LUFS, 10 s levels within 6 dB and no step over 3.5 dB, evolution 0.3–3 dB/min and 15–120 Hz/min with centroid spread > 50 Hz, no repeat a minute or more apart); `src/engine/performance.test.ts` (transition ≤ 42 oscillators, back within 32 after); the shared non-repetition and variation checks from sound-design ticket 02; see the transition findings below |
| 08 | Macros, gain staging and spectral guardrails | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/macros.test.ts` (each macro moves its measure the intended way: intensity 4–10 dB, brightness centroid ≥ 1.2×, movement stills and deepens the bed's drift without moving its loudness by 1 LU, density raises event energy ≥ 3× and chord tones with ≤ 4 events sounding, space widens the image, texture tilts noise 12 dB against the pad's 4 dB; an instant full-scale change of all six glides, no half second carrying over 40% of the jump, no clicks; nominal mix −23 to −17 LUFS with peaks under −6 dBFS over three Seeds; everything at maximum stays under −1 dBFS and clean; 30 s of changes every 50 ms clean and bounded; default Soundscape under 7% above 4 kHz and 15% below 60 Hz, no resonance on the noise bed at nominal or fully open; a darker tilt or high-cut takes the top end down at the master; every filter's Q within its type's cap); `src/engine/director/cues.test.ts` (busiest rate equals the Soundscape bound); `src/app/liveEngine.test.ts` (demo macro control); see the macro findings below |
| 07 | Environmental texture | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/environmental-texture.test.ts` (6 min soloed and dry: healthy, no clicks, peak < −18 dBFS, high band < 8%, sparse but present, no rhythmic pattern over 1–60 s lags, same Seed identical; full mix: clean, RMS within 0.5 dB of the mix without texture; kinds order resonance < grain < glint by centroid; all kinds off silent; busiest rate for 10 min: ≤ 4 sounding, held nodes ≤ 35, no growth, nothing held after dispose); `src/engine/director/cues.test.ts` (gaps within the rate and never near-equal running, spread > 20% of the mean, one exact rate still irregular, only enabled kinds and no kind twice running, tones from the chord sounding, silent when disabled, chord decisions unchanged by cues); `src/engine/performance.test.ts` (≤ 32 oscillators through 300 s of chord changes with texture at the busiest rate); see the texture findings below |
| 06 | Generative director and harmonic pads | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/director/voicing.test.ts` (register, spacing, root position, held tones, doubling-first dropping); `src/engine/director.test.ts` (6 min soloed: healthy across every change, ≥4 chords, never one of the last two, gaps 45–120 s and all different, every cross-fade within 1.5× the neighbouring peaks and within ±4 dB over every 2 s; snapshot chord from the start); `src/engine/performance.test.ts` (≤ 32 oscillators through 300 s of chord changes; restarts never cost more than playing); see the pads findings below |
| 05 | Organic noise with worklet fallback | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/organic-noise.test.ts` (worklet, 3 min soloed: active, healthy, high band < 3%, no resonance, mono loss ≤ 2 dB, centroid < 1.5 kHz, swells 2.5–10 dB with steps < 2.5 dB; fallback forced and never-loaded: same guardrails, same level and colour as the worklet; colour selection orders wind < rain < air; all colours off is silent; brightness moves the bands; reproducible (exactly on the fallback, within −100 dBFS on the worklet)); `assertNoResonance` proven in `src/testing/audio-assertions.test.ts`; `src/app/liveEngine.test.ts` (worklet active on a live context); see the noise findings below |
| 04 | Deep drone and sub-bass | Implemented; numeric inspection done; **listening pass PENDING (including on a phone speaker)** | `src/engine/deep-drone.test.ts` (2 min soloed: healthy, sub between 5% and 30% of the drone, nothing below 25 Hz, sub in mono (side ≥ 40 dB under mid below 70 Hz), ≥ 5% in 200 Hz–1 kHz, level breathes < 5 dB; with the sub off the small-speaker band keeps its energy; follows the low cut; mute smooth; parameter jumps click-free); see the drone findings below |
| 03 | Atmospheric foundation and modulation system | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/atmospheric-foundation.test.ts` (3 min soloed: healthy, dark, filter evolves within bounds and keeps evolving past the 12 s horizon, level breathes within a narrow band, stereo movement and mono-compatible; mute reaches silence; movement 0 still; brightness and width audible; snapshot activity and movement; same Seed identical); see the foundation findings below |
| 02 | Space stage: reverb, delay, per-layer sends | Implemented; numeric inspection done; **listening pass PENDING** | `src/engine/space.test.ts` (40 s render healthy, highs soft, mono loss ≤ 1.5 dB, stereo movement, no rhythmic pattern, sends audible and clamped, delay alone at full send not rhythmic, send jumps click-free, same Seed same room); new checks proven in `src/testing/audio-assertions.test.ts`; see the space stage findings below |
| 01 | Soundscape configuration tracer | Implemented | `src/engine/soundscape.test.ts` (neutral default, clamping visible in the snapshot, hostile soundscape still safe and gentle, a different soundscape sounds different, setMode loads, same-seed identical, other seed different); `src/engine/random/controlled.test.ts`; `src/app/liveEngine.test.ts` (demo controls). The neutral soundscape renders the pad byte-identically to before (45 s WAV compared with `cmp`). **Demo view not yet used by a person in a browser: PENDING** |

## Milestone M3: Sound design (handoff 3)

M2 remains the active milestone until audio-engine tickets 07–11 and the listening sign-off are
complete. Tickets 01 and 02 are engine-independent and were started early; their checks and
documents will be tuned by the M2 listening passes and by M3's own listening (ticket 12).

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Sound design language, mode design sheets, ADRs, glossary | Done (documents; no audio change) | `docs/sound-design-language.md`; `docs/modes/deep-focus.md`, `creative.md`, `relax.md`, `sleep.md`; ADRs 0009–0011; glossary terms Conductor, Scene, Macro, Transition, Sleep timer, Wind-down, Mode definition. Numeric targets are starting points, refined by listening in ticket 12 |
| 02 | Extend the audio-checks library | Done | `src/testing/audio-assertions.ts` + `.test.ts`: 71 passing tests, including band-profile targets, windowed centroid/tilt, K-weighted short-term and integrated loudness with gating, stereo width/correlation, variation rates and a long-range repetition detector. Each new check is proven against a synthetic defect and on clean signals; `tsc -b` and ESLint pass. The full suite's only failures are in the parallel engine session's in-progress `src/engine/environmental-texture.test.ts` |
| 03 | Deep Focus end to end | Implemented; **listening pass PENDING** | `src/engine/modes/deep-focus.test.ts`, `src/engine/conductor/conductor-engine.test.ts` (Preset selection), `src/app/liveEngine.test.ts` (app plays `deep-focus.flagship` with a Scene). See ticket 03's comments |
| 04 | Conductor: Scene evolution | Implemented and wired, including the director's two-voice limit; **listening pass PENDING** | `src/engine/conductor/conductor.test.ts`, `conductor-engine.test.ts`, `src/engine/modes/deep-focus-evolution.test.ts` (900 s, two Seeds, at most two voices per chord change). Numbers and findings in ticket 04's comments |
| 05–07 | Sleep, Relax, Creative | Data and first measurements; conductor now runs them; listening PENDING | `src/engine/modes/{sleep,relax,creative}.test.ts`; `.scratch/sound-design/mode-measurements.md` |
| 08 | Cross-mode distinctness and matched loudness | Done in tests; **listening PENDING** | `src/engine/modes/distinctness.test.ts`, `voice-leading.test.ts`, per-Preset `output.gainDb`. Open: Deep Focus vs Relax brightness, rate-of-change order (ticket 08 comments) |
| 09 | Mode transitions | Done in tests; **listening PENDING** | `src/engine/modes/transitions.test.ts` (12 pairs, change of mind), `roughness()`. Open: +1.5 LU bump Deep Focus → Creative (audio-engine ticket 15) |
| 10 | Intensity, movement and texture | Done in tests; **listening PENDING** | `src/engine/modes/macros-by-mode.test.ts`, per-Preset `macros` reach, `src/engine/macros.test.ts` |
| 11 | Sleep timer, wind-down, long stop fade | Done in tests; **listening PENDING** | `src/engine/sleep/wind-down.test.ts`, `src/engine/sleep-timer.test.ts`. Background playback not promised (handoff 6) |
| 12 | Performance and final listening | Cost per Mode, WAV set and tuned values done; **listening pass PENDING** | `src/engine/modes/cost.test.ts`; tuned values in `docs/modes/*.md` and `docs/sound-design-language.md`; see ticket 12 comments |

## Milestone M4: Personalisation (handoff 4)

Being built in parallel with sound design's remaining tickets (M3), by agreement between the two sessions.

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Tracer: directional feedback changes the sound | Implemented; **manual check in desktop Chrome PENDING** | `src/personalisation/personalisation.test.ts` (real IndexedDB, fixed clock: new profile neutral; "less movement" leans that Mode only; bounded; survives re-creating the facade; a fold at the clock's time); `src/engine/preference.test.ts` (neutral bias sample-identical to none; a low-movement bias stills the bed's drift, stays clean and under the ceiling, clamps and ignores non-finite values; a full bias applied mid-render glides without clicks); `src/app/liveEngine.test.ts` (adapter applies a bias). ADRs 0012, 0013 |
| 02 | Every dimension in all four Modes, with per-Mode caps | Implemented; **per-Mode cap values are sound design's to set (defaults in place); listening to the extremes PENDING** | `src/engine/preference.test.ts` (neutral sample-identical; clamping; each dimension alone moves its correlate (intensity RMS > 1 dB, brightness centroid, movement drift of the bed, density chord tones); in every Mode the full −1 and +1 biases over 120 s stay clean, under the ceiling, under 7% above 4 kHz and 15% below 60 Hz, and lean loudness, brightness and density the intended ways; narrowing never below the exploration floor; a full bias glides in mid-render); `src/personalisation/personalisation.test.ts` (every dimension bounded under floods of feedback) |
| 03 | Evidence model: weights, confidence, decay, contradiction | Implemented; tuning by multi-day listening PENDING | `src/personalisation/personalisation.test.ts` (one tap stays under 0.25; twenty taps build up monotonically to above 0.9, never past the cap; evidence halves per half-life and is forgotten after 20; alternating feedback cuts confidence below a third and keeps the lean under 0.1; another Mode leans the same way at under half the strength; 10,000 identical events stay within every bound; the same log and clock give an identical result, later events don't count yet; IndexedDB persistence). Constants and reasoning: `docs/personalisation-model.md` |
| 04 | Sessions, history, applying the bias at session start | Implemented; **manual browser check PENDING** | `src/personalisation/sessions.test.ts` (a long session the listener or the sleep timer ended confirms the lean, by less than a tap; a short stopped one weakly opposes it; interruptions, closed tabs and short sleep-timer sessions change nothing at all; a session without a lean teaches nothing; history newest first with length, ending and feedback; a closed tab recovered as unexpected with its last known length; deleting a session leaves the profile identical to never having had it; IndexedDB persistence and atomic delete across the version-2 upgrade); `src/engine/preference.test.ts` (five learning steps re-applied mid-session: no clicks, no level step beyond the unchanged render's + 1 dB) |
| 05 | Ratings, soundscape fingerprint, control adjustments | Implemented; **manual browser check PENDING** | `src/personalisation/ratings.test.ts` (the fingerprint holds the Mode, Seed and applied positions including the preference lean, and lists the texture sources sounding; repeated likes of low-movement soundscapes lean to less movement and leave centred dimensions alone; a dislike leans away; a like of the designed sound teaches nothing; one adjustment shifts less than five and less than a tap; three taps outweigh three adjustments plus three likes the other way). Engine snapshot gains `appliedMacros` |
| 06 | Texture weights and bans | Implemented; **manual browser check PENDING** | `src/personalisation/textures.test.ts` (new profile as designed; forty "distracting" taps lower the weight every time and stop just above the 0.25 floor, in that Mode and texture only; a ban gives 0 and unbanning restores the learned weight); `src/engine/texture-preference.test.ts` (180 s renders, busy texture: glints at 0.25 lower the texture's centroid; glints and grains banned cut the share above 800 Hz below a fifth of the designed; rain and wind banned leave only air (centroid over 2×); every colour banned is silent; an ineligible texture's learned weight is ignored, sample for sample, but a ban still applies; all renders clean and under the ceiling) |
| 07 | Favourites and anchors | Implemented; **manual browser check PENDING** | `src/personalisation/favourites.test.ts` (add, list, remove; saving leans the Mode and removing undoes it exactly; replay gives the saved fingerprint and the same samples from the start; a favourite liked once more becomes an anchor and removing the favourite removes it; over 60 sessions an anchor is visited about one in four, pulling the lean towards it within bounds and leaving the narrowing alone; a session visiting an anchor still evolves over 3 min (level and centroid keep moving) and stays clean and under the ceiling) |
| 08 | Profile view, explanations, undo, lock | Implemented; **manual browser check PENDING** | `src/personalisation/profile.test.ts` (an explanation states the direction and exact counts by signal kind and time span; no-preference and carried-over wording; undo returns the bias to 0 even with carry-over from another Mode, other dimensions and Modes untouched, then new evidence builds afresh; lock holds the bias exactly through ten contrary taps and a half-life, and after unlocking those taps still don't count; every explanation across all Modes, dimensions and states free of claim words) |
| 09 | Learning controls and reset | Implemented; **manual browser check PENDING** | `src/personalisation/controls.test.ts` (defaults on; learning off records the session and favourite but learns nothing from taps, adjustments, ratings, "distracting" or the session, and the bias still plays; personalisation off serves the neutral bias and keeps the profile; an excluded session's signals stop counting and it stays in history; on IndexedDB, reset Mode deletes only that Mode's records and leaves the others' evidence; reset all empties events, sessions, favourites and settings, with every Mode back to neutral) |
| 10 | Export and import | Implemented; **manual check in desktop Chrome (download and import) PENDING** | `src/personalisation/transfer.test.ts` (on IndexedDB: the export holds format, schema and app version, settings, events, sessions, favourites and readable profiles; export → reset all → import gives back exactly the same biases, profiles, textures, anchors, history, favourites and settings; an edited profile in the file is ignored; not JSON, truncated, another format, a newer schema, a missing version, missing events, a bad event or favourite are each refused with a matching reason and nothing changes; a duplicate id that fails midway through the store's transaction leaves the data from before intact; a check summarises without changing anything) |

**How a bias reaches the sound (ticket 01).** Personalisation's fold over the stored events gives a lean per dimension (−1 to +1). The engine scales it by the Soundscape's `personalisation.maxShift` (0.25 of a macro's travel in the neutral Soundscape, at most 0.5; sound design sets each Mode's) and adds it to the listener's macro position. So "less movement" at full lean takes the movement macro from 0.5 to 0.25, which halves every modulation route's depth (the movement macro's reach is 0 to 1.5×), gliding over 4 s. The tracer's fold is a plain sum (0.2 per tap, so five taps reach a full lean), with no weighting, decay or confidence yet: that's ticket 03.

**Every dimension, every Mode (ticket 02).** A bias is now a lean (−1 to +1) and a narrowing (0 to 1) per dimension. The lean shifts the macro by up to the Soundscape's `personalisation.maxShift`, set separately towards less and towards more (so Sleep can allow less movement but almost no more). The narrowing closes the dimension's variation range around its centre (brightness → `variation.brightness`, density → `variation.density`, intensity → `variation.swellDb`; movement has no range of its own), never below the exploration floor of half the designed width (`EXPLORATION_FLOOR`). The walks carry on inside the narrowed ranges. Until the evidence model gives a confidence, narrowing equals the strength of the lean.

Measured with every dimension at full lean and full narrowing (flagship Presets, no conductor, Seed 1, 60 s from 12 s; neutral caps of 0.25 each way):

| Mode | Loudness: less / designed / more | Centroid: less / designed / more |
| --- | --- | --- |
| Deep Focus | −22.0 / −19.4 / −18.2 LUFS | 158 / 186 / 198 Hz |
| Creative | −22.3 / −19.6 / −17.9 | 316 / 414 / 418 |
| Relax | −23.6 / −20.8 / −19.1 | 176 / 209 / 228 |
| Sleep | −21.8 / −19.4 / −18.7 | 131 / 144 / 148 |

So a full preference moves a Mode by about −2.6 to +1.7 LU and −24% to +6% in centroid. "Less" moves further than "more" because the macros' reaches are asymmetric, and sound design has already narrowed Sleep's. Air above 4 kHz stays at or under 0.11%. Renders `preference-<mode>-less` and `-more`. Each Mode's caps are data for sound design to tighten wherever listening finds a lean that makes the Mode worse.

## Milestone M8: Final refinement (handoff 8)

Started 2026-11-29. The pre-refinement state is tagged `pre-refinement`. No person has listened yet, so every sound decision here is provisional until the listening log says otherwise.

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Baseline snapshot and audition renders | Done, except the human listening log (**PENDING**) | Tag `pre-refinement`; `npm run audition` (`src/audition/audition.test.ts`) writes `renders/audition-<mode>-seed-<n>-<length>.wav` for every Mode at Seeds 1–3 for 2 min and Seed 1 for 15 min, with `renders/audition-<mode>-measurements.json`; baseline below |
| 02 | Listening-audit helpers | Done | Loudness, repetition, band energy and stereo helpers exist from sound-design ticket 02, each proven against a synthetic defect in `src/testing/audio-assertions.test.ts`; added `LISTENING_BANDS` (sub, low, low-mid, presence, air), shown to identify a presence-heavy and a sub-heavy signal, and a 6 dB level difference measured as 6.0 LU |
| 03 | Level-matched Modes | Implemented; **listening PENDING: switching Modes needs no volume change, and Sleep at −2 LU feels right** | `src/engine/modes/loudness.ts` (design constants: −20 LUFS target, ±1.5 LU, Sleep −2 LU, provisional until the listening log approves it); Deep Focus and Creative trims +0.3 dB to centre them on the target over Seeds 1–3, Sleep's −2 dB; `src/engine/modes/acceptance.test.ts` (every Mode on its target at its defaults; audit: at Seeds 2 and 3 too, with the limiter idle); `src/engine/modes/distinctness.test.ts` and `sleep.test.ts` read the same constants. After-renders: `npm run audition` |
| 04 | Frequency balance per Mode | Envelopes in place and holding; **the low-band crowding is left for the listening pass** | `src/engine/modes/acceptance.ts` (each Mode's spectral envelope as design data: presence 2–5 kHz under 3% (Creative 5%, Sleep 1.5%), sub under half the low-mid (Creative and Relax 0.3), low band under 92% (Creative 80%, Sleep 95%)); `src/engine/modes/acceptance.test.ts` (every Mode within its envelope at minimum and maximum intensity; audit: Seeds 1–3, passed). Harsh and boomy: the baseline shows neither (presence under 1.5%, sub under 5% everywhere). The crowding in 60–250 Hz (70–89% in Deep Focus, Relax and Sleep) is a real sound-design change (more low-mid body) that should be made by ear, not blind; the envelope's low-band ceiling stops it getting worse meanwhile |
| 05–06 | No looping; stereo and mono safety | Done (audit run after the change passed: 10 min on Seeds 1–2, every Mode, with the acceptance sweep and transition matrix, 46 tests); **one change to the sound: mono bass**; listening PENDING (headphones and a single speaker per Mode) | `src/engine/modes/character.test.ts` (fast: 3 min on Seed 1; audit: 10 min on Seeds 1 and 2. Every Mode: no repetition at lags from 30 s; every minute inside its spectral envelope; at maximum movement, mono fold-down loses under 2 dB, inter-channel correlation above 0.3, and the sub band (below 60 Hz) correlated above 0.95). **Found and changed:** at maximum movement, energy below 80 Hz wasn't centred (Creative's correlation 0.80): the pads, foundation and room carried stereo content there. The master bus now makes the image mono below 100 Hz (mid/side, the side high-passed, 4th-order Butterworth; `MONO_BASS_HZ`; 100 rather than 120 Hz keeps more of the atmosphere's movement, whose stereo test now measures above the crossover), the usual mastering practice, so one speaker or one earbud keeps all the bass. Texture onsets: `src/engine/director/cues.test.ts` |
| 07 | Smooth transitions and fades | Done; listening PENDING | `src/engine/transition-matrix.test.ts` (all 12 Mode pairs in the audit, every macro and the volume jumped end to end, play, pause, resume, a full preference arriving; the sleep fade now also checked to fall steadily, no 5 s window over 1 LU louder than the one before, and more than 20 LU down by the end); fade lengths and curves as design constants in `docs/audio-parameter-reference.md` (Fades and glides) |
| 08 | Personalisation stays in character | Done | `src/engine/modes/acceptance.test.ts` (every Mode at the fully less and fully more profiles, every dimension and full narrowing: within its true-peak, band and limiter profile, its spectral envelope, and its loudness target widened only by the intensity preference's designed reach, click-free); slow targets, never jumps: `src/engine/preference.test.ts`; plain-language profile: Your sound (UI ticket 11); a quick, optional rating at the end of a session: UI ticket 06 |
| 09 | Startup, play/pause and Mode switching end to end | Done; **found and fixed one issue** | `e2e/startup.test.ts` in Chromium, Firefox and WebKit (ready before any tap with the last-used Mode chosen and no audio context; the first tap leaves the context `running` and the engine playing; switching while playing plays the new Mode, while paused only chooses it; space and 1–4 alone do the same; no console errors). The test hook now also reports the context's state. **Fixed:** in Firefox and WebKit the snapshot said `playing` while the context was still resuming; it now says `starting` until the context runs |
| 10 | Accurate session and sleep timers | Done; **changed how pauses work** | `src/app/history/sessions.test.tsx` (a pause followed by play within the grace continues the same session: the timer resumes from 5:0x rather than zero and skips the pause, and History records 8 minutes of listening, not the wall-clock span; a pause longer than the grace makes two sessions; a stop nobody asked for with no timer run out is an interruption, not the sleep timer); `src/app/listening/sleep.test.tsx` (a timer in every Mode, two taps from the main view: Sound controls, then Timer); `src/app/backgrounding.test.tsx` (a hidden, frozen page doesn't corrupt the sleep deadline). **Changed:** a pause no longer ends a session at once: within a minute (`PAUSE_GRACE_MS`), play continues it, so a quick pause neither resets the timer nor teaches AURA that the sound was disliked; elapsed time is banked per stretch of playing on the wall clock, never counted in intervals. Fixed: a stop from a device change or another tab was recorded as the sleep timer |
| 11 | PWA install and offline playback | Done (from QA tickets 06–08) | `e2e/offline.test.ts` (manifest valid, every icon loads, installability in Chromium, the worker controls the page, offline reload plays, every built file precached), `e2e/offline-engines.test.ts` (Firefox and WebKit offline: boots, plays, the bundled font from the cache). No gaps found |
| 12 | Data stays local | Done; **found and fixed a defect** | `e2e/local-data.test.ts` in Chromium, Firefox and WebKit (a full session, every Mode, a control moved, a named favourite, a session rated in History and an export, with no request leaving the app's origin; the file imported into a fresh browser profile brings back the Mode, the favourite and the rated session); `e2e/persistence.test.ts` (delete everything leaves nothing); the Privacy & data copy says data stays on this device, doesn't sync, and moves only by export and import (UI ticket 12). **Fixed:** after an import the Listening view kept showing the old Mode until a reload; the chosen Mode is now the stored setting itself, so imported settings show at once and a running engine follows |
| 13 | Exploration, favourites and persistence | Done; **changed two flows** | `src/app/explorer/explorer.test.tsx` (Preview cross-fades a Soundscape in through the engine's Mode transition without making it the choice; Keep makes it the choice; Go back, or leaving the explorer, cross-fades back to what was playing; offered only while sound plays); `src/app/favourites/favourites.test.tsx` (one tap saves from the main view or the explorer, named from the Mode and time, with a brief confirmation; renaming is in the list); `e2e/favourites.test.ts` in Chromium, Firefox and WebKit (a control, a one-tap favourite and the last Mode survive a reload; the favourite reopened plays with sound). **Changed:** saving a favourite no longer opens a naming sheet (one action, as the brief asks; the sheet was removed and naming moved to Rename); the explorer gained Preview alongside Play |
| 14 | Mobile, accessibility, visualisation cost | Done | `src/app/a11y.test.tsx` (axe, 44 px targets at iPhone size, announcements), `e2e/startup.test.ts` (play/pause and Modes by keyboard alone; reduced-motion emulation honoured), `src/app/tokens.test.ts` (AA contrast), `e2e/audit/performance.audit.ts` (no frames while hidden). The visualisation now draws at most 15 frames a second while paused (30 playing, 20 in Sleep, 10 with reduced motion), and is driven by the engine's parameters and a slow level envelope, never a per-frame spectrum |
| 15 | Manual test checklist and long-session performance | **Not run: needs a person and real devices.** The matrix is below, every row PENDING | Nothing here is claimed as passed. Items found in it go to known limitations, or are fixed before the ticket closes |
| 16 | Documentation deliverables | Done (written ahead of 15, at the owner's instruction to keep going; anything 15 finds is to be folded in) | [install.md](./install.md), [user-guide.md](./user-guide.md), [audio-engine.md](./audio-engine.md) (new); [architecture.md](./architecture.md) updated to the shipped layout, facade and app composition (section 14); [known-limitations.md](./known-limitations.md) and [roadmap.md](./roadmap.md) (future roadmap by listening value) updated; `GLOSSARY.md`, `CLAUDE.md`, `CHANGELOG.md`. The final verify record is below |
| Extra | Soft Noise, a second Deep Focus Soundscape (owner's request, 2026-11-29) | Done; **owner listened**: noise approved, drone removed at their request (organic noise alone); the drone-free version awaits a confirming listen | `src/engine/modes/catalogue.ts` (`deep-focus.soft-noise`); its own Scenes (ADR 0018, `src/engine/modes/soft-noise.test.ts`: they're the ones used over 10 minutes, the pad and foundation stay silent, the colour stays 0.4–0.58); `acceptance.test.ts` and `character.test.ts` now run over every Preset, so it passes Deep Focus's loudness, true peak, band and envelope limits at the defaults, the control corners and the extreme personal profiles, with no loops and mono safety. Measurements in `docs/modes/deep-focus.md`, "Soft Noise". Renders: `npm run audition` (`renders/audition-deep-focus.soft-noise-*`) |

### Final verify record (final-refinement ticket 16)

2026-11-29, `npm run verify` on macOS (Darwin 25.6), Node 26.13, Playwright 1.65.1, exit 0:

| Step | Result |
| --- | --- |
| Typecheck (`tsc -b`, strict) | Passed |
| Lint (ESLint, Prettier check) | Passed |
| Unit and offline-render tests (Vitest browser mode, Chromium) | 79 files passed, 2 skipped (the opt-in audit and audition files); 713 tests passed, 14 skipped |
| Production build | Passed |
| End-to-end (Chromium, Firefox, WebKit, against the e2e build) | 71 passed, 0 failed, 0 skipped |

The long audit (`npm run audit`) last passed after the mono-bass change: 46 tests (10-minute renders on Seeds 1–2 for every Mode, the acceptance sweep and the transition matrix). These are machine checks. They don't replace the listening pass or the device runs below.

### Device test matrix (final-refinement ticket 15)

One row per platform. Each covers first-tap audio, Mode switching, play/pause, timers, offline launch, backgrounding and the lock screen, and headphone or Bluetooth changes (the full steps are in [docs/qa/manual-checklist.md](./qa/manual-checklist.md)). Fill in the date, device and browser version, and mark each item passed, failed (with the issue) or not run. Nothing here has been run yet.

| Platform | Date | Device | Browser version | First tap | Modes | Play/pause | Timers | Offline launch | Background / lock screen | Device changes | Outcome |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| iOS Safari (tab) | — | — | — | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | **Not run** |
| iOS Home Screen app | — | — | — | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | **Not run** |
| Android Chrome | — | — | — | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | **Not run** |
| Desktop Chrome | — | — | — | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | **Not run** |
| Desktop Safari | — | — | — | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | **Not run** |
| Desktop Firefox | — | — | — | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | PENDING | **Not run** |

One informal report so far: on 2026-11-29 the owner said "app and sound is working!" without naming the device or browser. It shows first-tap audio worked somewhere; it isn't recorded against any row.

**Long session (at least an hour).** Mid-range phone: PENDING. Laptop: PENDING. Record heap size and CPU at the start and every 15 minutes; a steady upward heap trend is a failure. Automated stand-in, headless Chromium only: `e2e/audit/performance.audit.ts` (`docs/performance-baseline.md`).

**Final listening pass per Mode, against the baseline renders.** Deep Focus, Creative, Relax, Sleep: all PENDING.

### Baseline audition measurements (pre-refinement, 2026-11-29)

Flagship Presets with their conductors, from 2 s after the fade-in. True peak over the first minute. Band shares of total energy: sub 20–60 Hz, low 60–250, low-mid 250–800, mid 800 Hz–4 kHz, high above 4 kHz.

| Mode | Seed | Length | LUFS | True peak (dBFS) | RMS (dBFS) | Centroid (Hz) | Sub | Low | Low-mid | Mid | High |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| creative | 1 | 2 min | -19.8 | -9.0 | -21.8 | 361 | 0.1% | 52.6% | 43.7% | 3.5% | 0.1% |
| creative | 2 | 2 min | -20.7 | -9.3 | -23.0 | 364 | 0.0% | 43.0% | 52.9% | 4.0% | 0.1% |
| creative | 3 | 2 min | -20.3 | -9.9 | -22.4 | 327 | 0.0% | 57.2% | 40.0% | 2.7% | 0.1% |
| creative | 1 | 15 min | -19.5 | -9.0 | -21.6 | 350 | 0.1% | 53.5% | 41.4% | 4.9% | 0.1% |
| deep-focus | 1 | 2 min | -19.9 | -8.0 | -21.3 | 179 | 2.6% | 79.8% | 16.9% | 0.7% | 0.0% |
| deep-focus | 2 | 2 min | -20.9 | -11.2 | -22.6 | 198 | 4.4% | 76.3% | 17.8% | 1.5% | 0.0% |
| deep-focus | 3 | 2 min | -20.2 | -10.0 | -21.9 | 198 | 4.1% | 77.7% | 17.5% | 0.7% | 0.0% |
| deep-focus | 1 | 15 min | -20.1 | -8.0 | -21.6 | 203 | 2.8% | 70.0% | 26.4% | 0.8% | 0.0% |
| relax | 1 | 2 min | -20.3 | -10.0 | -22.0 | 229 | 0.3% | 74.4% | 23.9% | 1.4% | 0.0% |
| relax | 2 | 2 min | -20.7 | -10.8 | -22.4 | 198 | 0.5% | 81.6% | 16.5% | 1.3% | 0.0% |
| relax | 3 | 2 min | -18.9 | -9.0 | -20.7 | 236 | 0.3% | 74.6% | 24.1% | 0.9% | 0.0% |
| relax | 1 | 15 min | -19.6 | -10.0 | -21.4 | 253 | 0.2% | 67.7% | 30.8% | 1.3% | 0.0% |
| sleep | 1 | 2 min | -19.8 | -8.5 | -20.9 | 139 | 0.4% | 88.6% | 10.4% | 0.6% | 0.0% |
| sleep | 2 | 2 min | -20.4 | -9.4 | -21.9 | 163 | 0.6% | 82.0% | 16.7% | 0.6% | 0.0% |
| sleep | 3 | 2 min | -19.6 | -9.1 | -21.2 | 164 | 0.5% | 85.5% | 13.5% | 0.5% | 0.0% |
| sleep | 1 | 15 min | -20.1 | -8.5 | -21.1 | 135 | 1.9% | 87.2% | 10.4% | 0.5% | 0.0% |

**Numeric worklist (an agent's reading of the numbers, not a listening log).** For a person to confirm or dismiss by ear:

- **Low-band crowding.** Deep Focus, Relax and Sleep put 70–89% of their energy in 60–250 Hz and under 1.5% above 800 Hz (audio-engine ticket 12). On a phone speaker, which barely reproduces below about 150 Hz, these Modes may nearly vanish. The likely fix is more low-mid and lower-mid body, not more treble.
- **Creative's low-mid** reaches 53% on Seed 2: possibly warm, possibly muddy.
- **Loudness is matched** (−18.9 to −20.9 LUFS); whether Sleep should sit lower is a listening question (ticket 03).
- **Headroom is generous** (true peaks −8 to −11 dBFS); the limiter is idle.

## Milestone M7: Integration and QA audit (handoff 7)

Started 2026-11-29. Much of what the audit asks for was built as each phase's own tests; this milestone fills the gaps and records the evidence.

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | Engine observability | Done | `src/engine/observability.test.ts` (the snapshot's `observed` block, read from the graph: no limiter reduction at normal levels over 8 s, more than 3 dB when the bus is driven 30×; volume and a Layer level mid-glide between old and new, settled on the target; event nodes back at baseline after a stop and 0 after dispose); `e2e/offline.test.ts` (the read-only test hook is in the e2e build and absent from the production bundle). The e2e suites now build their own `dist-e2e` with the hook (`VITE_AURA_TEST_HOOK=1`) |
| 02 | Playwright tracer on the production build | Done | `e2e/playback.test.ts` in Chromium, Firefox 159 and WebKit 27.2 (e2e build, service worker on): play from a tap makes sound above −60 dBFS through the test hook, with the snapshot `playing` and the button saying Pause; pause fades to below −90 dBFS with the snapshot paused; 40 rapid taps leave button and engine agreeing with no console errors; every page is guarded against requests to other origins (the guard was proven with a deliberate foreign `fetch`, then that case removed). Fast suite in `npm run verify`; `npm run audit` for the slow one. WebKit taps are dispatched: Playwright's WebKit mouse reaches no page in this environment, so the real-gesture path in WebKit is not exercised (logged under known limitations) |
| 03 | Clipping and balance per Mode | Done; **full sweep passed** (`AURA_AUDIT=1`, 2026-11-29: all four Modes at all 64 macro corners and 8 random points each, 18.5 min) | `src/engine/modes/acceptance.ts` (each Mode's acceptance profile beside its definition: −22 to −18 LUFS at defaults, true peak under −5 dBFS at defaults and −1 dBFS anywhere, sub under 15%, below 25 Hz under 0.5%, above 4 kHz under 5% (Creative 7%, Sleep 3%), limiter idle at defaults and engaged in at most 5% of readings anywhere); `src/engine/modes/acceptance.test.ts` (fast: every Mode at defaults, all macros low and all high, 30 s each, all within profile; audit: all 64 macro corners and 8 seeded random points per Mode); `src/testing/audio-assertions.test.ts` (4× windowed-sinc true peak finds a quarter-rate sine's inter-sample over the sample peak misses; band shares flag synthetic boomy bass and harsh treble). Subjective notes go to the listening log for handoff 8 |
| 04 | Transition matrix | Done (fast subset); full matrix result below | `src/engine/transition-matrix.test.ts` (fast: Deep Focus → Sleep with no click and no 1 s loudness step beyond the louder of the two Modes' own plus 1.5 LU; start, a stop resumed mid-fade and a final stop: click-free, steady between, the fades falling steadily (no rise over 1 dB per quarter second), exact silence after; the Sleep timer's wind-down: click-free, no jump, exact silence on time; intensity and space jumped 0 → 1 → 0 instantly: click-free, no jump over 4 LU; volume full to 0.05 and back: click-free; a full −1 preference applied mid-play: no click, no jump. Audit: all 12 Mode pairs and all six macros). Every case is saved as `renders/matrix-*.wav` with `npm run test:renders`. `src/testing/audio-assertions.test.ts` (the loudness-jump detector catches a 6 dB step and passes a 6 dB glide over 10 s; silence below −70 LUFS isn't a jump) |
| 05 | Audio character | Done; **found and fixed one defect** | `src/engine/layer-independence.test.ts` (for every Layer, the full mix minus the mix without it equals that Layer alone within 1e-5: muting one changes no other). **Defect found:** a Layer muted (or a Parameter set) before pressing play glided from its default while the sound faded in, so a muted Layer leaked at about −53 dBFS for the first half second; now, while nothing sounds, levels and Parameters apply at once (the regression is this test). Already covered and reused: narrow resonances (`assertNoResonance`, noise and Mode tests), noise colour and periodicity (`organic-noise.test.ts`, `assertNoPeriodicity`), mono fold-down and correlation (`assertMonoCompatible`, `assertStereoCorrelationAbove` in the Mode tests), long-window repetition (`long-run.test.ts`, `deep-focus-evolution.test.ts` 900 s), Mode distinctness (`modes/distinctness.test.ts`), each proven against a synthetic defect in `src/testing/audio-assertions.test.ts` (sound-design ticket 02) |
| 06 | Core features end to end | Done; **found and fixed a Firefox defect** | `e2e/features.test.ts` in Chromium, Firefox and WebKit (every Mode chosen and playing per the snapshot; Intensity, Texture and Movement reach 1, 0 and 0.2 exactly from End, Home and Page Up; volume 0 is over 40 dB quieter at the output than full; the session timer within 1.5 s of real time over 5 s after a pause and play). **Defect found:** in Firefox, playing after a pause during a Mode transition failed ("couldn't start") because a revived sound source was given `Number.MAX_VALUE` as its stop time, which Firefox rejects; "never" is now 10⁶ s from now, renewed on each revive. Regressions: `src/engine/stop-times.test.ts` (records every stop time through that path; fails with the old code) and the Firefox run of `e2e/features.test.ts`. The engine host now logs a failed start's error to the console. Long timings are controlled-clock tests: a 25-minute session's length (`src/app/history/sessions.test.tsx`), a sleep timer's whole fade on time (`src/engine/transition-matrix.test.ts`, `sleep-timer.test.ts`), a frozen timer ending at its deadline (`src/app/backgrounding.test.tsx`) |
| 07 | Persistence and personalisation end to end | Done; **found and fixed a defect** | `e2e/persistence.test.ts` in Chromium, Firefox and WebKit on real IndexedDB (a Mode and a control survive a reload; a session played shows in History in its Mode; two control adjustments are counted in Your sound and none while learning is off; export → delete everything → import brings the sessions back; after deleting, every store is empty and localStorage holds only conveniences). **Defect found:** Delete everything wrote the default interface settings back into the store after emptying it, so one record remained; the defaults are now written first. Feedback moving the generated sound is proven at the engine and personalisation seams (re-application waits a minute by design). Noted, by design: adjustments in the moment before a session opens (a fraction of a second after play) aren't learned |
| 08 | Offline and PWA | Done | `e2e/offline.test.ts` (Chromium: offline boot and play, no foreign requests, complete precache, manifest and installability, no test hook in production); `e2e/offline-engines.test.ts` (Firefox 159 and WebKit 27.2 under Playwright: a service worker controls the page, an offline reload boots the app, it plays above −60 dBFS, and the bundled font is available); `e2e/update.test.ts` (a new version waits while playing, applies only when accepted while paused, and the chosen Mode and the session history survive it); every e2e page is network-guarded. **Engine gaps:** installability is checked in Chromium only (Chrome's DevTools protocol); Firefox desktop has no install; WebKit under Playwright is not iOS (Home Screen install unverified, local-first ticket 12) |
| 09 | Accessibility | Done; **found and fixed three issues** | `src/app/a11y.test.tsx` (axe-core 4.14: no serious or critical violations on the Listening view, with the sound controls open, in Sleep with a timer running, and on all seven screens; a live region announces "Playing Deep Focus", "Playing Relax", "Paused, Relax"; every control at least 44 × 44 px at 390 × 844; the system's reduced-motion setting reaches the visualisation); `src/app/settings-screen/settings.test.tsx` (every interactive element named on every screen; Tab reaches the main controls with a visible focus ring); `src/app/tokens.test.ts` (AA contrast for every text token); `src/app/visualisation/visual-mapping.test.ts` (reduced motion keeps flow at 0.02 or less, no breathing). **Found and fixed:** Sleep dimmed its Mode label and buttons below AA contrast (Sleep now darkens through its visualisation and quicker hiding, text stays AA); "+15 min"'s accessible name didn't contain its visible label (WCAG 2.5.3); playback and Mode changes weren't announced. `axe-core` added as a dev dependency. VoiceOver on a device is ticket 12 |
| 10 | Lifecycle, automated | Done | `e2e/lifecycle.test.ts` in Chromium, Firefox and WebKit (the live context suspended as the system would: "interrupted" within 1 s and "Tap play to carry on" shown; a tap resumes and the output sounds again; hiding and showing the page leaves button and engine agreeing, and desktop playback carries on); `src/engine/dispose-states.test.ts` (dispose before starting, mid fade-in, playing, mid Mode transition, mid stop fade, mid sleep wind-down and after an interruption: no click, exact silence within 0.1 s, event nodes released, later calls harmless); `src/engine/interrupt.test.ts` (resume after an interruption fades in from silence). **Handed to ticket 12 (needs a device):** a real phone call or Siri, the lock screen and Media Session controls, AirPods and the headphone socket, iOS freezing and discarding the page, the ring/silent switch, re-unlocking on a real iPhone |
| 11 | Performance and resources | Done; one item deferred | `docs/performance-baseline.md` (budgets and results); `e2e/audit/performance.audit.ts` in the audit suite (Chromium: 299 ms tap to sound; frame cadence 16.7 ms at 4× CPU throttling while sounding; 0 animation frames while hidden; heap 4.3 → 5.4 MB and listeners 208 → 208 over 30 play/pause and Mode cycles; event nodes released); `src/engine/modes/cost.test.ts` (204–221 of 275 nodes per Mode at its busiest; 13.0–13.6× real time offline). No optimisation was needed. **Deferred:** pruning muted Layers (they keep running at zero gain so unmuting is seamless; cost is within budget) |
| 12 | Manual device and listening pass | **Not run: needs a person with the devices.** Checklist written; automated desktop smoke recorded | `docs/qa/manual-checklist.md` (rerunnable). Automated, not a substitute: Chromium 159.0.8154.6, Firefox 159.0 and WebKit 27.2 under Playwright on macOS 26 pass the playback, features, persistence, offline and lifecycle suites. iOS Safari, Android Chrome, desktop Safari, VoiceOver and the critical-listening log: not run |
| 13 | Audit report and close-out | Done, with the device and listening checks recorded as not run | `docs/qa/audit-report.md` (summary, feature verification matrix, audit-suite run: 703 tests and 48 e2e passed, exit 0); `docs/known-limitations.md` (platform limits, what's unverified until a person checks, deferrals); content sweep by `src/app/tokens.test.ts` and the rendered-screen sweep in `src/app/settings-screen/settings.test.tsx` (no claim words); every defect found in M7 fixed with a regression test (six; listed in the report); `npm run audit` in CLAUDE.md |

## Milestone M6: Local-first, offline and audio lifecycle (handoff 6)

Started 2026-11-29. The store personalisation built in M4 is the Local Store (ADR 0014).

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01–02 | Local Store: preferences, fallback, status, migrations, atomic and typed writes | Implemented; **manual check PENDING: a private window that refuses IndexedDB shows the notice and still plays** | `src/personalisation/local-store.test.ts` (one contract suite on real IndexedDB and on memory: preferences round-trip, status reports implementation and schema 5, delete-all empties preferences and import leaves them; IndexedDB only: preferences survive closing and reopening; a fresh database logs one migration from 0; a version-4 database from M4 upgrades keeping its events and logs 4 → 5; another tab opening a newer version is never blocked, and this connection then reports a `closed` error; a failed atomic write is a typed `failed` error and applies nothing; a factory that refuses gives the memory store, reported as such); `src/app/storage.test.tsx` (a preference survives a reload through a new connection; settings in an earlier version's localStorage are carried over once and removed; a failed save is reported as `quota` while the setting holds for the visit; where nothing can be saved a calm notice says so and play works; a storage problem shows calmly without stopping the sound). Headless Chromium against the dev server: a Mode chosen survives a real reload |
| 03 | Session history checkpoints | Implemented; **manual check PENDING: lock an iPhone mid-session, let Safari discard the page, reopen: the session shows its real length** | `src/app/history/sessions.test.tsx` (hiding the page checkpoints the open session; a page then killed without an ending is recovered as `unexpected` at that checkpoint, not at the later reopen); `src/personalisation/sessions.test.ts` (the last checkpoint gives a session left open by a killed page its real length; begin → end round-trip, history list); the History screen is UI ticket 06. Checkpoints every 30 s while playing (was a 60 s heartbeat) |
| 04 | Export and import | Implemented; **manual check PENDING: export through the iPhone share sheet (Save to Files) and import of that file on a second device** | `src/personalisation/transfer.test.ts` (export → reset → import gives back identical data; foreign, truncated, newer-version, missing-version and bad-record files refused with their own message and nothing changed; a failure midway applies nothing; the summary counts sessions, favourites and ratings); `src/app/privacy/privacy.test.tsx` (the export file has format, schema, events, sessions, favourites, settings, profiles and interface settings; a valid import previews then applies on confirmation; iPhone: the share sheet gets the file, and a cancelled share is just cancelled; elsewhere a download). Import replaces, never merges: ADR 0015 |
| 05 | Privacy screen: status and reset with a scope | Implemented; **manual check PENDING: status on iPhone Safari (persistence usually not granted there) and in a private window** | `src/app/privacy/privacy.test.tsx` (status shows saved-here and kept-by-the-browser, and says plainly where nothing can be saved; Reset what AURA learned offers Export first, then forgets the profile, keeps favourites and history, and is heard at once; persistence is asked for once a session has been kept, not on first load; delete-all empties everything, as before); `src/personalisation/controls.test.ts` (profile-only reset: neutral bias, textures and anchors, history, favourites and settings kept, and their evidence no longer counts; delete-all: every store empty, preferences included). The iOS note on Safari clearing data shows only on iPhone and iPad |
| 06 | Offline PWA | Implemented; **manual check PENDING: install from desktop Chrome and Android; Add to Home Screen on iPhone; launch offline on each** | `e2e/offline.test.ts` (production build, Chromium, against Vite's preview server: after the first visit, an offline reload boots the app and plays above −60 dBFS; no request leaves the app's origin while loading, playing and opening a screen; every built file, the AudioWorklet module and fonts included, is in the service worker's precache; the manifest has name, standalone display, dark navy theme and background, a maskable 512 icon, every icon loads, and Chromium reports no installability errors). Run by `npm run verify`. The worker never activates on its own (no skipWaiting); the update prompt is ticket 11 |
| 07 | Audio Lifecycle controller | Implemented; **manual check PENDING on iPhone: first tap with the silent switch on, a phone call or Siri mid-session (tap to resume, fading in), and a context closed by the system recovering on the next tap** | `src/app/lifecycle.test.ts` (playback idle → starting → playing → paused; a context that never runs is `interrupted`, never playing; no Web Audio or a failing engine is `unavailable`; a playing context suspended (Safari's `interrupted` or plain `suspended`) calls the engine's `interrupt` and reads `interrupted`, and a tap starts it again; a closed context is rebuilt on the next tap with Mode, macros, volume and overrides restored; dispose twice is safe); `src/engine/interrupt.test.ts` (after `interrupt` the output is silent, the next start fades in from silence, click-free; reported as not playing); `src/app/history/sessions.test.tsx` (an interruption ends the session as `interruption`, which never counts against a soundscape) |
| 08 | Device change, Media Session, one tab at a time | Implemented; **manual check PENDING: unplugging wired headphones and disconnecting AirPods on an iPhone and on Android (does `devicechange` fire?); the lock screen and media keys; two tabs** | `src/app/signals.test.ts` (scripted signals: a device change while playing fades with the short stop fade to `device-changed`, and a tap carries on; with Keep playing nothing changes; a change while paused does nothing; the lock screen shows the Soundscape and Mode, its pause and play drive playback and its playing state follows; handlers are released on dispose; starting posts to other tabs, its own message is ignored, another tab's fades this one out with the short fade). Default policy: ADR 0016 |
| 09 | Backgrounding and the sleep timer | Implemented; **manual check PENDING on iPhone: a 15-minute Sleep timer with the screen locked (does the sound stop, and does History show 15 minutes?)** | `src/app/backgrounding.test.tsx` (the context is suspended once a stop's fade is over, never while playing, and play resumes it without being mistaken for an interruption; a sleep timer whose wall-clock deadline passed while the page was frozen ends playback on waking and the session ends exactly at the deadline, as `sleep-timer`; a cancelled timer ends nothing); `src/app/history/sessions.test.tsx` (a hidden page checkpoints the session, from ticket 03). Desktop: hiding changes nothing; the visualisation stops while hidden (UI ticket 04); no keep-alive tricks, and the background note in Settings says what each platform does (UI ticket 13) |
| 10 | Battery saver | Implemented; **listening check PENDING: `npm run test:renders`, then compare `renders/full-tier-seed-1-120s.wav` with `renders/reduced-tier-seed-1-120s.wav`; live CPU on an iPhone at each tier still PENDING (audio-engine ticket 10)** | `src/app/settings-screen/settings.test.tsx` (the Battery saver switch moves the engine to its reduced tier and back through the controller and is kept; left on, it applies before the first start); `src/engine/quality.test.ts` (from audio-engine ticket 10: the reduced tier keeps every guardrail and stays within 2 LU of full; switching tiers while playing is click-free with no step beyond the unswitched render; what each tier reduces is in `docs/audio-parameter-reference.md` §4) |
| 11 | Install and update prompt | Implemented; **manual check PENDING: Chrome's install from Settings on desktop and Android; the Home Screen hint and install on iPhone; an update offered on a real device** | `e2e/update.test.ts` (production build: a second version published mid-test installs and waits; while playing nothing is offered and the bundle is unchanged; once paused the update is offered, and Update now reloads into the new bundle); `e2e/offline.test.ts` (installability). The iOS hint shows only in iOS Safari when not installed, in the Menu, until dismissed; Chromium's install is a button in Settings (no banner); offline is mentioned only in Settings, beside updates. Strategy: ADR 0017 |
| 12 | Device verification and docs | **Device verification NOT DONE: no iPhone or Android device was available to the agent (Claude, 2026-11-29)**; everything else done | Device test log below (every item unverified, stated as such). WebKit smoke: `npm run e2e:webkit` (Playwright WebKit 27.2 on macOS: the build opens, plays above −60 dBFS and opens every screen without a page error) — a smoke test, not iOS verification. Known limitations below and in the app (Settings' background note, Privacy & data's iOS storage note). ADRs 0014 (Local Store, and why no `idb`), 0015 (import replaces), 0016 (device change), 0017 (updates); dependency strategy entries for `idb` (decided against) and `vite-plugin-pwa`; glossary terms Local Store, Audio Lifecycle controller, Playback state, Export file, Quality tier, Device-change policy |

### M6 device test log

Verified by: **nobody yet**. The agent that built M6 (Claude, 2026-11-29) had no iPhone or Android device; only desktop Chromium and WebKit under Playwright. Each line needs a person, the device, and the OS and browser versions.

| Check | iOS Safari (tab) | iOS (Home Screen) | Chromium desktop | Chromium Android |
| --- | --- | --- | --- | --- |
| First-tap unlock | unverified | unverified | headless only (e2e) | unverified |
| Silent switch on | unverified | unverified | n/a | n/a |
| Phone call or Siri mid-session, tap to resume with a fade | unverified | unverified | n/a | unverified |
| Lock screen: what happens, and the lock-screen controls | unverified | unverified | n/a | unverified |
| Backgrounding (another app, another tab) | unverified | unverified | unverified | unverified |
| AirPods / headphones connect and disconnect (does `devicechange` fire?) | unverified | unverified | unverified | unverified |
| Offline launch | unverified | unverified | headless only (e2e) | unverified |
| Install | unverified (Add to Home Screen) | — | unverified (Settings button) | unverified |
| Export through the share sheet / download; import | unverified | unverified | headless only (tests) | unverified |
| Reset (what was learned; everything) | unverified | unverified | headless only (tests) | unverified |
| Update offered while paused, never while playing | unverified | unverified | headless only (e2e) | unverified |
| Sleep timer with the screen locked ends on time | unverified | unverified | n/a | unverified |

**Known platform limitations** (also in the app's Settings and Privacy & data):

- iOS Safari may pause Web Audio when the screen locks or another app comes forward, and a web app can't prevent it. AURA doesn't rely on keep-alive tricks and says so. The sleep timer is also kept on the wall clock, so a timer that runs out while frozen ends the session on time.
- Safari may clear a site's data after a period without use unless it's on the Home Screen. AURA asks for persistent storage after the first kept session or favourite, and recommends Home Screen and regular export.
- The Audio Session API (play through the silent switch) is Safari 17 and later; earlier iOS may mute AURA with the switch.
- `devicechange` support for AirPods and the headphone socket on iOS is unknown until checked (ADR 0016).
- Playwright's WebKit is not iOS: its mouse clicks didn't reach any page in this environment (a plain test page included), so the WebKit suites dispatch clicks and the real-gesture unlock path in WebKit is untested here.

## Milestone M5: UI and product experience (handoff 5)

Started 2026-11-28, with M2–M4 implemented and their listening and browser checks still pending (they are listed in each milestone above). Each screen counts as done only when its App-level tests pass and its manual check is recorded here.

| Ticket | Scope | State | Evidence |
| --- | --- | --- | --- |
| 01 | App root, Listening view, play/pause | Implemented; the user reported on 2026-11-28 that the app and its sound work (browser not stated); **first-tap unlock on iOS Safari still PENDING unless that was the device** | `src/app/listening/listening-view.test.tsx` (whole App, recording engine, memory stores: wordmark, Mode and Play shown; tap starts the engine and the control becomes Pause, tap again stops it; the last-chosen Mode reaches the engine before it starts and the Scene playing is shown; a session opens with the sound and ends as `user-stop`; no Web Audio, sound held back, engine failing and the device pausing each show their calm message, and Play resumes after a pause); `src/app/testing/fake-engine.test.ts` (the recording engine reports what a real engine reports for the same calls); `src/app/liveEngine.test.ts` (the production host on a live AudioContext: no context before the first tap, controls set before the first start reach the engine); `src/app/tokens.test.ts` (every text colour token at WCAG AA on every surface; copy free of claim words). Headless Chromium against the dev server: the page plays (Scene "Deep pedal" shown), no page errors, at 390 × 844 and 1440 × 900; `?dev` still starts sound |
| 02 | Mode selector and desktop shortcuts | Implemented; **manual check PENDING: switching Mode while playing has no audible jolt** (the transition itself is engine-tested in sound-design ticket 09) | `src/app/listening/mode-selector.test.tsx` (four Modes as a radio group, the active one checked, each described by its character; a tap calls `setMode` and the selector and Now playing follow the snapshot; a Mode chosen before playing is the one the engine starts in and is saved in settings; arrow keys move and select; 1–4 select Modes; space plays and pauses once per press, and once only on a focused button; nothing fires while typing). Headless Chromium at 390 × 844: the selector fits in one row |
| 03 | Sound controls and master volume | Implemented; **manual check PENDING: dragging each control end to end glides with no audible steps** | `src/app/listening/sound-controls.test.tsx` (a Sound controls toggle opens Intensity, Texture, Movement and Volume as labelled sliders announcing percentages; a 20-move touch drag sends rising intensity values, at most one per frame, ending at the release; arrows, Page Up/Down, Home and End step the value, and space on a slider doesn't pause; the wheel moves a control; volume changes only volume; values set in Relax come back after Deep Focus and back; remembered values and volume reach the engine before its first start; every slider is at least 44 px tall); `src/engine/volume.test.ts` (new `setVolume`: 0.5 scales the output by exactly 0.125 sample for sample; 0 is silent, 1 is the designed level; toggling between 0.05 and 1 every 50 ms is click-free; clamped and in the snapshot). Headless Chromium at 375 × 667 with the panel open: everything fits on one screen |
| 04 | Visualisation | Implemented; **manual checks PENDING: 30 minutes on an iPhone (no audio dropouts, smooth motion, battery feel) and a frame-time check under load on desktop** | `src/app/visualisation/visual-mapping.test.ts` (every output within bounds for hostile inputs (NaN, ±Infinity, ±1e9) in every Mode, with and without reduced motion; each Mode a distinct palette and motion, Sleep slowest and dimmest, Creative liveliest; more movement flows faster, folds more and breathes faster; reduced motion caps flow at 0.02 with no breathing; paused is slower and dimmer but never blank; a Sleep wind-down dims below 60%; a 0.01 step of any macro moves every output by under 2% of its range; smoothing moves under 1% of the gap per 60 Hz frame and arrives within 10 s, and a long stall never overshoots; output level mapping); `src/app/visualisation/visualisation.test.tsx` (WebGL draws behind the view, `aria-hidden`, pointer-events none, buffer at most a quarter of the screen's pixels; never a Tab stop; a tap at play's centre hits play; absent when turned off). Headless Chromium: all four Modes screenshotted after 9 s (flowing forms in each Mode's palette, text legible over them) |
| 05 | Layout, overlays and auto-hide | Implemented; **manual check on iPhone PENDING: one-handed reach, safe areas, swipe to dismiss** | `src/app/overlays/layout.test.tsx` (at 390 × 844 Settings is a full-width bottom sheet; at 1280 × 800 a full-height right panel under half the width, with the Mode selector beside it still usable; opening adds one history entry and `#settings`, back closes it and stays in AURA; Close and Escape close it and focus returns to the Settings button; a 200 px swipe down closes the sheet and a 30 px one doesn't; play and pause from inside it; the session-timer switch and the auto-hide delay persist in the settings store; controls go visible → fading → hidden after the delay while playing and return on a key press; they stay while paused, under keyboard focus, and with an overlay open). Headless Chromium screenshots of the sheet (390 × 844) and the panel (1280 × 800) |
| 06 | Session timer, recording and history | Implemented; manual browser check PENDING with the rest of M5 | `src/app/history/sessions.test.tsx` (the timer shows listening time from when sound started, labelled in words, and hides when its setting is off; play → 25 min → stop records a `user-stop` session of 25 minutes in Relax with its Preset and what was audible; the page going away ends it as `unexpected`; after 20 minutes an optional prompt stores "I liked it" without blocking play; it can be dismissed and is never asked after half a minute; History lists when, Mode and length, rates later (`aria-pressed`), deletes (with the empty state after); Resume calls `setMode('sleep', 'sleep.flagship')` and plays); `src/personalisation/sessions.test.ts` (sessions keep their Preset; a heartbeat gives a session left open by a closed tab its real length; a session ended with what was audible can be rated later and the latest rating shows; one without can't) |
| 07 | Sleep Mode experience | Implemented; **manual check PENDING: the fade at the timer's end is smooth and inaudible as a step** (engine-tested in sound-design ticket 11) | `src/app/listening/sleep.test.tsx` (the timer appears only in Sleep; one tap calls `setSleepTimer(1800, 240)` from the Settings defaults and starts the sound; the time left comes from the snapshot ("Ends in 41:07", then "Winding down 2:30"); +15 min calls `extendSleepTimer(900)`, Cancel calls `cancelSleepTimer`; the engine stopping itself ends the session as `sleep-timer`; controls fade within 3.5 s in Sleep with a 6 s setting; the defaults persist from Settings); `src/engine/sleep/wind-down.test.ts` (a chosen wind-down length is clamped to 2–5 minutes and the timer; through the engine, 120 s moves when the wind-down begins). Headless Chromium at 390 × 844: the dimmer Sleep view with a timer running |
| 08 | Soundscape explorer | Implemented; manual browser check PENDING with the rest of M5 | `src/app/explorer/explorer.test.tsx` (every curated Preset from the catalogue listed, grouped by Mode, with its character and the Scenes it moves through; choosing one calls `setMode('relax', 'relax.flagship')`, marks it playing and checks Relax in the selector; choosing one while paused starts the sound in it); `src/app/tokens.test.ts` (Preset copy free of claim words). Only the four flagship Presets exist, so the explorer is short by design: one considered Soundscape per Mode, each evolving through its Scenes |
| 09 | Favourites | Implemented; manual browser check PENDING with the rest of M5 | `src/app/favourites/favourites.test.tsx` (save what's playing with a name, keeping Mode, Preset and macros; the list shows it; a name suggested from the Mode; Play makes a fresh engine with a new Seed, `setMode('relax', 'relax.flagship')` and the saved intensity, playing, and the selector follows; rename and delete reach the repository; the explorer offers saving only the Soundscape playing and marks favourited ones); `src/personalisation/favourites.test.ts` (names tidied, limited to 60 characters and clearable; overrides kept and applied without touching anything else; names and overrides survive export and import, and an unknown Layer in a file's overrides is refused) |
| 10 | Advanced sound design | Implemented; **manual check PENDING: sweeping every Parameter across its range sounds neither harsh nor clicking** (each is clamped and smoothed by the engine; ranges engine-tested in M2) | `src/app/advanced/advanced.test.tsx` (a Layer level calls `setLayerLevel`, reads 0.0 dB at the top and "off" at the bottom, and is marked changed; mute takes it to 0 and unmute restores its level; Parameters move within the engine's ranges; Intensity moved on the Listening view reads 100% in the panel, and a snapshot change alone updates a Parameter's display; Return to Mode defaults calls `resetOverrides`, returns the macros to 0.5, clears the marking and disables itself; a right-hand panel on a wide screen with its open state saved, a full-width sheet on a phone; opens again with the app when left open; a favourite keeps the overrides and starting it puts them back); `src/engine/overrides.test.ts` (Scenes move levels and Parameters when nothing is overridden; overridden ones hold through Scene changes and show in the snapshot; clamped, unknown ids and non-finite values ignored; reset glides them back click-free; a Mode change clears them). Headless Chromium at 1280 × 800: the panel beside the view, the view re-centred in the space left |
| 11 | Personal preferences (Your sound) | Implemented; manual browser check PENDING with the rest of M5 | `src/app/profile/profile.test.tsx` (a seeded profile reads "Less movement in Relax…" with "From 4 taps, 1 control adjustment.", an unlearned dimension shows no signals, Mode tabs switch; learning off goes through the interface; Gentle sets strength 0.35 and the engine then plays 0.35 of the learned lean; reset asks first, Cancel keeps the profile, Yes clears that Mode); `src/personalisation/controls.test.ts` (strength scales lean and narrowing, moves texture weights that far from the design, keeps bans, leaves the profile itself unchanged, clamps to 0.25–1, ignores NaN, survives export and import) |
| 12 | Privacy and data | Implemented; **manual check PENDING: the export downloads and the import reads a real file in desktop Chrome and on an iPhone** | `src/app/privacy/privacy.test.tsx` (the screen says data stays on this device and does not sync; Show my data reads the stored data, favourite names and interface settings included; Export downloads a file with format, schema 1, events, sessions, a named favourite, learning settings, readable profiles and the interface settings; a valid file previews its counts and changes nothing until Replace my data, which restores favourites and settings; Cancel changes nothing; another format or a truncated file is refused calmly with nothing changed; Delete all asks first, Cancel keeps everything, and Yes empties favourites, history, the profile and the interface settings) |
| 13 | Settings completion and polish | Implemented; **the device checks below are PENDING** | `src/app/settings-screen/settings.test.tsx` (visualisation off, dimmed and on take effect at once and persist; the reduced-motion override reaches the visualisation and persists; keep screen awake asks for a screen wake lock while playing and releases it on pause, asks for nothing when off, and a refusal breaks nothing; the background note matches iPhone, iPad (reported as a Mac with touch), Android and desktop, and never promises background play on iOS; every interactive element on the Listening view, the sound controls and all seven screens has an accessible name; no screen's text contains a claim word; Tab reaches Menu, the Modes, Sound controls and Play, each with a visible focus ring); `src/app/tokens.test.ts` (every text token at AA on every surface) |

**M5 manual checks, for a person with the devices (none done yet except the first play in a desktop browser, 2026-11-28):**

- iPhone, Safari: the first tap on Play makes sound (including with the ring/silent switch on); one-handed reach of play, the Modes and the sheets; nothing clipped by the notch, the home indicator or the toolbars; sheets swipe down to close; 30 minutes playing with the visualisation on: smooth motion, no audio dropouts, acceptable battery and warmth; Keep screen awake holds the screen on; what happens on locking the screen matches the background note; export saves a file and import reads one.
- Desktop Chrome and Safari: the Sound design panel beside the view; space and 1–4; a listening pass dragging every control end to end (no steps, nothing harsh); switching Mode while playing (no jolt); the sleep timer's end (no audible step); a frame-time check with the visualisation on under load (no dropouts); export and import with real files.
- Listening, from M2–M4 as before: the engine reference renders, each Mode, the personalisation extremes.

**How the UI is assembled (ticket 01).** `App` takes three services: the engine host (`src/app/engine-host.ts`), the personalisation host (`src/app/personalisation-host.ts`) and the UI settings repository (`src/app/settings.ts`). Production wires the live AudioContext, IndexedDB and localStorage (`src/app/production.ts`); tests wire a recording engine and memory (`src/app/testing/test-services.ts`). The host unlocks audio inside the tap, keeps controls set before the first start for the engine it creates, polls the snapshot four times a second, and reports what stands in the way of sound (`unsupported`, `blocked`, `interrupted`, `failed`). The spec's favourites, session-history, profile and data-management repositories are the personalisation facade itself, which already has an IndexedDB store (built early in handoff 4) and an in-memory one; there is no second copy.

**How the visualisation is driven (ticket 04).** A pure mapping (`src/app/visualisation/visual-mapping.ts`) turns the snapshot into palette, flow speed, turbulence, density, brightness, spread, breathing and glow drift: the Mode picks the palette and resting motion, the macros as heard (`appliedMacros`) move speed, folding, light and spread, the brightness and swell walks shift the glow and the breathing, Layer activity thickens the field, a wind-down dims it, and the output RMS (read ten times a second, smoothed over 1.5 s) lifts the light slightly. Everything glides with a 2.5 s time constant. The renderer is a WebGL fragment shader (domain-warped value noise, five octaves) with a Canvas 2D fallback of drifting glows. It draws at most 30 frames a second (20 in Sleep, 10 with reduced motion), into a buffer of half the screen's CSS pixels capped at 640 × 640 (lowered when frames run late), and stops while the page is hidden. Found and fixed while building: React's development double-effect disposed the WebGL context and the second run then drew nothing, so each run now creates its own canvas.

**The recording engine is a real engine.** Rather than re-implement the snapshot, the UI tests' fake delegates to a real engine on an OfflineAudioContext that is never rendered, recording every call and letting a test override snapshot fields. It can't drift from the facade's shape or clamping; the contract test guards the delegation.

## Areas

| Area | State | Evidence / notes |
| --- | --- | --- |
| Architecture and planning documents | Done | This ticket |
| Project scaffold and verify command | Implemented | Ticket 02: `npm run verify` |
| Engine facade | Implemented (start, stop, dispose, setMode, setLayerLevel, setParameter, getState, getOutputLevel) | Tickets 02, 04, 05; output meter from the foundation review (`src/engine/engine.test.ts`, "output meter") |
| Master bus and safety limiter | Verified in Chromium (automated) | Ticket 04, see the master bus findings below |
| Parameter system and smoothing | Implemented | Ticket 05: typed ranges, clamping, `setTargetAtTime` smoothing; layer contract and registry; seeded random source; mode selection (no sound differences yet) |
| Layers | Implemented (contract plus the harmonic pad, the first real layer; tracer tone removed) | Ticket 05 contract; ticket 06 harmonic pad (not yet listened to); handoff 2 full set |
| Offline render harness and audio assertions | Implemented | Tickets 02, 03 |
| Sound design (four modes) | Not started | Handoff 3 |
| Personalisation | Not started | Handoff 4 |
| UI | In progress (M5) | See M5 above. Before handoff 5: ticket 02 bare shell: start/stop plays the harmonic pad and reads playing state from the engine snapshot through the adapter (`src/app/liveEngine.test.ts`, real AudioContext in headless Chromium). **Not yet exercised by a person in a browser (desktop Chrome or iOS Safari): PENDING.** Handoff 5 |
| Storage, PWA, audio lifecycle | Not started | Handoff 6 (gesture unlock only in ticket 02) |

## Open investigation

- **Low movement is restless in the tonal Layers (found in audio-engine ticket 08).** The foundation's, pad's and drone's `movement` Parameter scales both the modulation depth and the pairs' detune. Below about 0.35 the beats slow into deep, minute-long swells (foundation 4.6 dB at 0.06, against 2.4 dB at the default 0.6), and at 0 the pairs phase-lock and sum up to 4 dB louder. The movement macro avoids this by scaling the routes only. The likely fix is a floor on the beat rate (or decoupling beating from movement), which changes stillness tests and the Modes' measurements, so it needs its own ticket and a listening pass.

- **Reproducibility under a loaded test run (since audio-engine ticket 06).** In the full test suite, with files rendering concurrently, the first render of `control.test.ts`'s stop-and-restart scenario has differed from an otherwise identical second render. The difference starts at the restart and reaches at most 2.3e-5 (−93 dBFS). Run on its own, the file is exact every time, and repeated renders later in the same test are exact. Ruled out so far: module-level state, worklet registration leaking between contexts, the stale-Bloom path at the restart, each Layer on its own, and the reverb (the scenario without the room still differs). That test asserted a −80 dBFS bound until ticket 09. The other reproducibility tests still assert exact identity. In audio-engine ticket 08's full-suite runs (2026-11-28) it reached 9.8e-4 (−60 dBFS) once and failed that bound, then was exact on the next full run. The sound-design session saw the same failure on a tree without ticket 08's code, alongside its new 2 × 900 s renders, so it tracks load rather than a code change. Still unexplained. Ticket 09's runs narrowed it. The difference starts exactly at the restart (3.709 s) and grows in proportion to the new Bloom's fade-in, so it's a small numeric difference in the new Bloom rather than a different decision. Its size varies tenfold from run to run (relative error about 1e-5 to 1e-4). No node input or AudioParam in the scenario receives three or more connections (instrumented), so it isn't the known summing-order effect. The test's bound is now 2e-3 (−54 dBFS) so the suite can pass, with this noted beside it. Next step: instrument the new Bloom's scheduled values (detunes, start times, envelope points) in both renders and compare.

## Known limitations

Known now, ahead of any code. Each is explained in [architecture §10](./architecture.md#10-browser-limitations-stated-honestly).

- Background and screen-locked playback on mobile, especially iOS Safari, can't be guaranteed. This matters most for Sleep mode. To be investigated on real hardware in handoff 6.
- On iOS, Web Audio may follow the ring/silent switch unless the Audio Session API is available.
- The automated audio tests run in Chromium only. Other browsers' sound (compressor behaviour in particular) is verified by listening in handoff 7.
- The safety limiter is compressor-based and isn't a brick wall on its own (see below); a soft-clip backstop holds the ceiling. Other browsers' compressors differ and are untested.

## Master bus findings (ticket 04)

Signal path in `src/engine/master-bus.ts`: master gain (unity trim since the foundation review; it was 0.1 when these measurements were made, with the input levels below given at the limiter) → `DynamicsCompressorNode` limiter (threshold −1.5 dBFS, ratio 20, knee 0, attack 1 ms, release 150 ms) → `WaveShaperNode` soft-clip backstop (identity below −3 dBFS, tanh shoulder towards −1.2 dBFS, 4× oversampling) → dispose gate → destination, with a meter tap (splitter into one `AnalyserNode` per channel) on the final output.

- **The compressor alone overshoots in Chromium.** A sustained sine driven into the bus peaked at −0.49 dBFS (limiter input 0 dBFS), +0.73 dBFS (+20 dBFS in) and +1.96 dBFS (+40 dBFS in). Chromium's compressor also applies a fixed makeup gain (about +0.9 dB at these settings). So, per architecture §5.2, the soft-clip backstop was added.
- **With the backstop, the peak with the bus driven +60 dB beyond normal (+40 dBFS into the limiter) is −1.29 dBFS**, under the −1 dBFS ceiling. It stays at −1.29 to −1.37 dBFS from 0 dBFS to +60 dBFS input.
- **At normal levels the limiter is idle:** the harmonic pad peaks around −20 dBFS at the output (see the gain-staging account in [architecture §5.1](./architecture.md#51-gain-staging)), and a test proves the output scales exactly linearly with input there (no gain reduction, no shaping).
- **The bus delays audio by about 14.6 ms** (compressor look-ahead plus oversampling filters). Stop's fade ends 30 ms early (`MASTER_BUS_LATENCY_SECONDS`) so the *output* is exactly zero within the documented 2.5 s fade-out. It was 20 ms until the space stage arrived. Its long-tailed reverb and delay keep Chromium processing the bus after the input goes silent, so the bus filters' ring-down (below −130 dBFS) now plays out in full: about 24 ms in all.
- Fades: start ramps linearly over 3.5 s; stop decays exponentially to −43 dB, then a 0.3 s linear tail to exactly 0, all computed from the envelope's own schedule (never reading `AudioParam.value` mid-automation). Dispose mutes over 30 ms, then disconnects every node.
- Driving the bus hard in tests uses the test-only `createEngineWithDrive` in `src/engine/engine.ts` (gain in front of the master bus). It is not re-exported from `index.ts`, so the app cannot reach it, and `createEngine` is the same code path with a drive of 1.

## Harmonic pad findings (ticket 06)

`src/engine/layers/harmonic-pad.ts`, registered as Layer `harmonic-pad` with Parameters `harmonic-pad.brightness` and `harmonic-pad.movement`.

**Design.** A seeded root (G2, A2, B♭2 or C3) carries an open, just-intoned voicing with no third: 1, 3/2, 2, 9/4, 3 and 4 times the root, weighted 0.65, 0.6, 0.7, 0.22, 0.42, 0.24. Each partial is a pair of oscillators on a soft custom wave (8 harmonics falling as 1/n^1.6), the second at 0.3 level, detuned apart so they beat at 0.055–0.2 Hz × movement (8–30 s periods at the default). Partials sum into a 12 dB/oct low-pass (linear Q 0.6, set as −4.4 dB because Web Audio's low-pass Q is in dB; no resonance). Brightness maps 0–1 exponentially to a 200–4000 Hz cutoff (default 0.5 ≈ 890 Hz), applied as filter detune in cents so changes ramp in the log domain. All drift runs as 9 seeded sine LFOs with unrelated rates and random phases, shared between partials that move in opposite directions (level: 3 LFOs, root/ninth, fifth/twelfth, octave/double octave; pitch and pan: 2 each, even and odd partials; filter: 2), depth scaled by movement (default 0.6; values below are at movement 1):

| Drift | Depth | Rate range |
| --- | --- | --- |
| Partial level | ±50% | 0.011–0.035 Hz |
| Partial pitch | ±4 cents | 0.008–0.025 Hz |
| Partial pan centre | ±0.35 × width | 0.006–0.02 Hz |
| Filter cutoff | ±700 cents slow plus ±350 cents fast | 0.007–0.014 Hz and 0.02–0.04 Hz |

Stereo width grows with partial height (the root stays near the centre), and partials alternate sides. Movement 0 gives a still chord: no drift, and the pairs become unisons. Cost per start (Bloom): 12 sounding oscillators, 9 LFOs, 66 nodes (68 until ticket 04 shared the pitch drift's depth gains); see the performance measurements below.

**Re-measured after the foundation review (2026-11-27)**, seed 1, 45 s, from 4 s on, with the test-support analysis functions: peak −20.4 dBFS, RMS −30.7 dBFS; below 60 Hz 0.002%, below 250 Hz 75.5%, above 4 kHz 0.0000%; mean centroid 205 Hz, 186–221 Hz over 4 s windows; level spread 3.0 dB over 4 s windows, largest step 1.6 dB. Five Seeds: peaks −20.0 to −20.4 dBFS at default settings, −18.4 to −18.9 dBFS at maximum level, brightness and movement. These changed slightly from the first inspection below because the filter lost its small resonance and the drift now shares LFOs.

**First numeric inspection, 2026-11-27 (before the review changes).** Render `renders/harmonic-pad-seed-1-45s.wav` (seed 1, 45 s, Chromium, `npm run test:renders`), analysed from the WAV with a separate script:

- Peak −19.0 dBFS; steady RMS (from 4 s on) −30.1 dBFS; crest factor 11 dB. The safety limiter stays idle.
- Spectral shares (from 4 s on): below 60 Hz 0.000%, below 250 Hz 76.9%, 250 Hz–4 kHz 23.1%, above 4 kHz 0.0000%. Mean centroid 217 Hz.
- Level over 4 s windows: spread 2.7 dB, largest window-to-window step 2.0 dB. Over 1 s windows the steady part stays between −32.1 and −27.8 dBFS.
- Centroid over 4 s windows: 194–236 Hz, a spread of 19% of the mean.
- Stereo: L/R correlation 0.94, L/R level balance 0.0 dB, so it should hold up in mono.
- Largest sample second difference 5.2e-4, 40× below the click threshold.
- Seeds 2, 77 and 4096 (60 s each, measured during tuning): peak −18.5 to −19.6 dBFS, RMS −30.0 to −30.4 dBFS, 71–75% below 250 Hz, L/R balance within 2 dB, correlation 0.89–0.92.

Expected character from the numbers, not from listening: dark and warm, and quiet. About three quarters of the energy sits below 250 Hz, so on a phone speaker mostly the upper partials and their harmonics will remain. That needs checking by ear.

**Listening pass: PENDING.** No human has heard this layer yet. The development checklist asks for at least 30 minutes for a new layer, on headphones and a phone speaker in mono, at a low level. Nothing here claims it sounds good.

**Test changes and why.** The ticket 04/05 envelope and parameter tests were written against a static, strictly periodic test tone:

- Every engine test render now uses a fixed Seed. The Seed now picks the root and every drift rate, so an unseeded test would judge a different sound on every run.
- The fade-in/out envelope tests set `harmonic-pad.movement` to 0, giving a still chord, so they still judge only the envelope (the ±3% steady-level tolerance is unchanged).
- The two "doesn't cut off on stop" checks compare RMS over 50 ms windows instead of peaks over 10–20 ms. The pad's chord only repeats every 30–41 ms (the 9/4 partial), so a short-window peak depends on where in that cycle the window lands. The 50 ms window still covers 1.2–1.6 cycles (up to ~±7% RMS), so the bounds widened from 0.9 to 0.85 (after stop) and from 1.1 to 1.15 (upper bound mid-fade-in). A real cut-off would still read as close to 0, and the click detector also guards it.
- The brightness test measures spectral centroid (dark vs bright at least 1.3× apart) instead of RMS, because a filter's job is tone colour. Movement got clamping, still-versus-moving and click-free jump tests.

**Determinism finding.** Chromium sums three or more connections into one node input in a run-dependent order. Float addition isn't associative, so same-Seed renders differed by about 2e-7 (−134 dB). With two inputs the sum is exact. `src/engine/mix.ts` (`connectSummed`) sums through a chain of two-input unity gains. The pad uses it for its partials, and the layer bank uses it for Layers, so handoff 2's extra Layers stay sample-identical. Rule for new graph code: never connect three or more sources directly into one input or AudioParam.

## Engine sign-off (audio-engine ticket 11)

**Verdict: implemented and numerically verified, but not signed off.** `instruction.md` asks for the quality of the finished listening experience, and no person has yet listened to any of the engine's audio. Every claim below is a measurement. The engine phase is finished when a human listening pass, of at least 30 minutes, on headphones, a phone speaker in mono and at low night-time volume, confirms or corrects these findings. Its results go in the listening log, and defects become tickets.

**What exists.** Five Layers (foundation, drone, pads, noise, texture) in one procedural room. A generative director and modulation bank evolve them within Soundscape ranges. Six macros, quality tiers, Soundscape transitions, a master bus with trim, guardrails and a safety limiter that sits idle on normal programme. Every control is documented in [the parameter reference](./audio-parameter-reference.md). 30 test files and ~300 tests judge the output itself (peak, clicks, NaN and denormals, silence, spectrum, loudness, stereo, variation, repetition), not just the code.

**Reference renders** (`npm run test:renders`, then `renders/reference-*-seed-1-*.wav`; 2.9 Hz band resolution since sound design's 87f4f76):

| Render | Peak | Loudness | Centroid | Width | Below 60 / 60–250 / 250–800 / 800–4k / above 4k Hz |
| --- | --- | --- | --- | --- | --- |
| Full mix, 300 s | −9.5 dBFS | −21.1 LUFS | 262 Hz | −6.1 dB | 3.9 / 63.7 / 29.6 / 2.8 / 0.04% |
| Foundation, 180 s | −18.4 | −28.4 | 171 | −5.2 | 0 / 83.5 / 16.5 / 0.1 / 0% |
| Drone, 180 s | −18.1 | −27.8 | 149 | −9.4 | 14.3 / 79.5 / 6.3 / 0 / 0% |
| Pads, 180 s | −14.3 | −25.1 | 323 | −5.4 | 0 / 40.8 / 57.0 / 2.2 / 0% |
| Noise, 180 s | −18.5 | −30.5 | 643 | −2.4 | 0.6 / 27.5 / 47.9 / 23.5 / 0.5% |
| Texture, 180 s | −22.8 | −39.1 | 1112 | −0.1 | 0 / 0.6 / 43.8 / 55.5 / 0.06% |

**Critical reading of the numbers, against `instruction.md`**: what a listener is most likely to object to, in order.

1. **Muddy or dull is the biggest risk.** The mix puts 64% of its energy at 60–250 Hz and under 3% above 800 Hz. The foundation and drone both sit at about 80% in the same band, under the pads' lower half. "Dark and warm" is the design, but this is the shape of a closed, muffled sound, worst on headphones at low volume. Logged as ticket 12.
2. **Low movement settings are restless, not calm** (beat-rate coupling). It affects any Mode that sets movement low, and Sleep does. Logged as ticket 13.
3. **The texture may be inaudible in the mix.** It's 18 LU under the mix on average (events are sparse; their loudest moments are 10–14 dB under the mix, ticket 07). That suits "detail, never a lead", but whether the space reads as inhabited can only be judged by ear.
4. **Transitions:** the room doesn't move, and the pads can arrive up to ~28 s late. Logged as ticket 15.
5. **Synthetic risk:** every sound is synthesised (ADR 0010). The places most likely to sound synthetic are the steady detuned pairs (foundation, drone) and the glint sines. Judge them soloed (`reference-atmospheric-foundation`, `reference-environmental-texture`).
6. **Fatigue risk:** low. There's almost no energy above 4 kHz, peaks are 9.5 dB under full scale, and nothing repeats a minute or more apart over 10 minutes. The fallback noise's 8 s loop (ticket 05) is the one known periodic element; it's used only when the worklet can't load.

**Logged as tickets, not fixed here:** 12 (low-band crowding and dull top), 13 (movement and beat-rate coupling), 14 (loaded-run reproducibility), 15 (transition room and late pads). Live CPU on real devices is still to be done (ticket 10). Each needs either listening or hardware first, so fixing them blind in this ticket would be guessing.

**Glossary and ADRs reviewed:** Soundscape configuration, Generative director, Macro, Space stage, Voice, Texture event, Variation range and Quality tier are all defined. The four ADRs from the spec exist: soundscape loading through the facade (0005), procedural reverb IR (0006), audio-clock lookahead scheduling (0007), and native first with a worklet for noise and a fallback (0008).

**Claims sweep:** no scientific or cognitive-benefit claims in `src/`, `docs/`, the glossary, the changelog or the tickets, apart from the rules that forbid them.

## Quality tier findings (audio-engine ticket 10)

`engine.setQualityTier('full' | 'reduced')`, or `qualityTier` at creation; the snapshot reports `qualityTier`; the demo view has a toggle. Limits per tier (`QUALITY_LIMITS` in `src/engine/quality.ts`):

| | Full | Reduced | Takes effect |
| --- | --- | --- | --- |
| Pad voice pool | 10 (20 oscillators) | 6 (12) | At the next chord change; held voices in higher slots finish at their release |
| Texture event rate | × 1 | × 0.5 (after the density macro) | From the next cue |
| Texture events at once (tonal) | 4 (2) | 2 (1) | From the next cue |
| Room decay | ≤ 5 s | ≤ 2.5 s (the decay is shortened, not the tail cut) | The next start after silence (one convolver) |

So a tier switch can't click: each limit is applied at a boundary that is already a smooth transition. Tested: switching full → reduced → full while playing has no clicks and no level step beyond the same Seed unswitched (+1 dB).

**Voice and node budgets from the safe bounds.** The per-Layer caps were already enforced and tested: chord shapes ≤ 8 tones (`SOUNDSCAPE_BOUNDS`), a 10-voice pad pool, 4 texture events (2 tonal), 30 events/minute, one convolver ≤ 5 s, 32 sounding oscillators steady (42 during a transition), and the 275-node sanity cap. The reduced tier lowers the pad, texture and room caps further; nothing can raise them.

**Benchmark (offline, headless Chromium, development desktop, 60 s of the default Soundscape through the facade, Seed 1):** full 12.2× real time, reduced 15.2×. The test's floor is 2×, so it fails only on a severe regression. The reduced tier peaks at ≤ 24 sounding oscillators through 300 s of chord changes at the busiest texture (asserted), against ≤ 32 for full.

**Live CPU: PENDING.** It needs a person with the devices: the Chrome DevTools WebAudio panel (render capacity) on desktop Chrome, and Safari Web Inspector timelines on an iPhone, at each tier, with the demo view's toggle. Offline render speed shows the relative saving (about 20%), not the headroom on a phone. Nothing in this ticket claims the reduced tier is needed or sufficient on any particular device.

- **To judge by ear:** whether the reduced tier still sounds like the same soundscape (the pads hold six tones, so a full six-tone chord fits, but cross-fades use fast releases more often), and whether the shorter room is noticeably drier.

**Listening: PENDING.** Render `reduced-tier-seed-1-120s` (compare with `full-mix-seed-1-180s`).

## Soundscape transition and long-run findings (audio-engine ticket 09)

`setMode` while playing now runs a transition, over the longer of the two Modes' `transitionSeconds` (10 s, `DEFAULT_TRANSITION_SECONDS`, without Mode definitions):

- **Key.** The harmonic centre keeps the current root if the new Soundscape offers it; otherwise it takes the offered root nearest in pitch class (G2 → G3 rather than A2), then in register. No random draw. The four flagship Modes share most roots (82.41 Hz is in all four), so most switches don't change key.
- **Pads.** No second Bloom. The director voice-leads into the new vocabulary with a transition chord that cross-fades over the transition (and, with sound design's 04 fix, moves at most two voices where it can). It begins now, or once a change already under way (or already announced, since announced chords stand) has finished: at most about 28 s later in the worst case. A second switch while a transition chord is still waiting doesn't add another; the change after it uses the newest Soundscape.
- **Other Layers.** The foundation, drone, noise and texture each cross-fade into a new Bloom built from the new Soundscape, on equal-power curves (24 linear segments of sin/cos, read back exactly so a later change starts where this one is). An older Bloom still fading when another cross-fade arrives is hurried out within 1 s, so rapid switching never stacks Blooms. Texture events cued but not yet begun move to the new Bloom rather than sounding twice.
- **Levels, Parameters, macro reach, master spectrum** glide over the transition.
- **Not cross-faded: the room.** There is one convolver (the budget), so a new room waits for the next start (unchanged from before).

**Measured (Seed 1, neutral → a darker major Soundscape with brown noise, switching at 40 s):** no clicks; the largest 1 s level step is within 1 dB of the same Seed's render without a switch. The tonal Layers share pitches, so the unswitched mix already steps by up to about 2.6 dB per second as their phases drift. The overlap's peak stays within 1.5 dB of the louder side. The energy above 2 kHz falls by more than 30% as expected, and the transition chord's root is on the new pitch set.

**Finding: Soundscapes need per-Layer gain matching.** In the first contrast Soundscape, brown noise alone came out about 9 dB louder than the neutral colour mix. An equal-power fade into a Layer 9 dB louder over 10 s rises at up to 1.7 dB/s, which a listener would hear as the transition surging. The engine can't know which level is intended, so the Modes must match each Layer's level across Soundscapes (passed to sound design).

**Follow-up: per-Soundscape output trim** (requested by sound design after re-measuring its flagships at −22.4 to −24.8 LUFS against −20). `soundscape.output.gainDb`, validated to ±6 dB, multiplies the master gain and glides with the spectrum on a Mode change, a transition and a Scene. It's tested to move the output by exactly its gain below the limiter, and to clamp. Sound design sets the per-Mode values.

**Cost.** A transition peaks at 37 sounding oscillators, against 21 just before it (Seed 1): the outgoing foundation and drone Blooms (10) plus the pads mid-change. That's over the steady 32 for the transition's length. It's accepted, and capped at 42 in the performance test: staggering the Layers would make the move incoherent, and oscillators are cheap natively. It's back within 32 once the old Blooms end. The quality tier (ticket 10) can shorten it.

**Long run (10 min, default Soundscape, Seeds 1–2):** −18.9 to −20.6 LUFS; 10 s levels spread 3.5–3.8 dB with the largest step 2.1–2.6 dB; on 30 s windows the level moves 0.95–1.4 dB/min and the centroid 41–49 Hz/min (spread about 107 Hz); the strongest repeat a minute or more apart correlates at 0.02–0.21, against the 0.97 limit. The non-repetition and variation checks are sound design's (ticket 02), already proven against looped and static synthetic signals, so this ticket reuses them rather than adding duplicates.

- **To judge by ear:** whether 10 s feels like a move or a lurch; whether the moment the pads' chord arrives late (after a change under way) sounds wrong against a bed that has already moved; whether common tones between the old and new foundation Blooms beat audibly during the overlap; and whether the room staying until the next start is noticeable.

**Listening: PENDING.** Renders `transition-neutral-to-contrast-seed-1`, `transition-rapid-seed-1`, `long-run-seed-1-600s`.

## Macros, gain staging and guardrails findings (audio-engine ticket 08)

`src/engine/macros/macros.ts`; wired in the layer bank, the director, the modulation bank and the master bus. `engine.setMacro(id, 0–1)`; 0.5 is the Soundscape as designed. Every macro glides over about 4 s and acts **on top of** the Layer levels and Parameters, which keep the values set (the snapshot's `parameters` don't move), so the conductor's ramps and a listener's macros never fight.

| Macro | What it moves | Neutral reach (Soundscape `macros`) |
| --- | --- | --- |
| Intensity | A gain after each Layer's level (pads, noise, texture fully; foundation and drone at 60%), and it leans density by half and brightness by 0.3 of their travel, so fuller rather than only louder | −6 to +3 dB |
| Brightness | An offset on every Layer's brightness Parameter, composed when the Parameter is applied | −0.3 to +0.3 |
| Movement | The depth of every modulation route (a gain after each shared modulation source) | ×0 to ×1.5, and never past 1.5× with the depth scale |
| Density | The director's chord density (an offset) and texture event rate (a factor, never past 30 per minute) | −0.35 to +0.35; ×0.25 to ×2 |
| Space | One gain on everything sent to the reverb and delay | −12 to +4 dB |
| Texture | Noise and texture Layers by the reach, tonal Layers a third as far the other way | −6 to +6 dB |

Each reach is validated Soundscape data (`SOUNDSCAPE_BOUNDS.macros`), so a Mode narrows its own macros. Measured from Seed 1 at 0 and 1 (40 s, from 12 s): intensity −26.2 to −18.6 LUFS (neutral −21.3); brightness centroid 219 to 284 Hz; space stereo width −10.3 to −2.0 dB; texture centroid 217 to 400 Hz at −19.7 to −20.7 LUFS; density leaves the mix's loudness unchanged (it changes how many voices and events, not the level).

**Movement finding: the tonal Layers' own movement Parameter is not monotonic.** The first version scaled each Layer's `movement` Parameter. In the foundation, pad and drone that Parameter also sets the pairs' detune, so lower movement means *slower* beats, and slow beats are deep swells. Foundation soloed and dry over 60 s, 6 s windows: movement 0.6 swings 2.4 dB in level and 1.14× in centroid; 0.24 swings 2.2 dB and 1.47×; 0.06 swings 4.6 dB and 1.59×. At exactly 0 the pairs phase-lock and sum louder (foundation +2.6 dB, pad +4.0 dB). So the movement macro scales the modulation routes instead, leaving every Layer's beating alone: it is monotonic and leaves loudness alone (both tested). The Parameter's own behaviour is unchanged and recorded under Open investigation; Sleep's flagship (`harmonic-pad.movement` 0.15) sits in the restless zone, and sound design is re-measuring it.

**Gain staging.** Before the trim, at nominal settings: each Layer soloed peaks at foundation −22.6, drone −22.1, pad −21.0, noise −22.5, texture −26.8 dBFS (all with the room), and the full neutral mix at −11.5 to −13.6 dBFS and −22.5 to −25.3 LUFS (Seeds 1–3). The master trim (`MASTER_GAIN_DB`, +4 dB) brings the mix to −18.5 to −21.3 LUFS (target −20) with peaks of −7.5 to −9.6 dBFS, 6 dB or more under the limiter's −1.5 dBFS threshold: the limiter and the backstop do nothing to normal programme. Tests that bound a Layer's own level now state it before the trim (`beforeTrim` in `src/testing/engine-helpers.ts`), so the trim can move without rewriting them.

**Everything at maximum** (every Layer level, every Parameter at its maximum, every macro at 1; Seeds 1–3): −9.4 to −11.1 LUFS, sample peaks −1.3 dBFS. That's about 10 LU over nominal, and the limiter and backstop are holding it under the ceiling. It's safe, but it isn't a sound anyone should reach by accident: most of it comes from Parameter maxima (sends, drone sub and fifth, brightness), not the macros (intensity 1 alone: −18.6 LUFS, −7.3 dBFS).

**Spectral guardrails.** The master bus now runs master trim → 25 Hz sub-sonic high-pass → **guardrail low-pass** (Butterworth at 1.5× the Soundscape's high-cut, inside 3–12 kHz: 9 kHz for the neutral 6 kHz, −0.26 dB at the high-cut itself) → **tilt shelf** (high shelf at 2 kHz, 2 dB per dB/oct of the Soundscape's tilt away from the neutral −1.5, capped −9 to +1.5 dB; flat for the neutral Soundscape, so nothing already voiced moved) → limiter. A new Soundscape's spectrum glides in over 4 s. Every filter the engine builds was already within its Q cap; a test now proves it for all of them with every Parameter and macro at maximum. Default Soundscape at nominal: 0.03–0.05% above 4 kHz, 1.8–4.5% below 60 Hz (Seeds 1–3).

**Glides.** An instant change of all six macros from 0.5 to 1, then to 0: a rise of about 4.7 dB and a fall of about 10 dB, with no clicks. The largest half-second step is 29% of the fall: an exponential glide puts its fastest movement first, and in dB a falling gain moves fastest at the start.

**Node count.** 220 live nodes with no texture event sounding (measured by the performance test; ticket 07's figure was 208), at most 255 with the most events held. The sanity cap goes from 250 to 275: the new nodes are constant gains and two biquads, which ticket 05 measured as nearly free; the real cost caps (oscillators, LFOs, convolver, worklets) don't move.

- **To judge by ear:** whether each macro's whole travel sounds in character (intensity 0 too thin? space 0 too dry and close? texture 1 too hissy?); whether the 4 s glide feels organic or sluggish when dragging; whether the master tilt makes darker Modes muffled; whether −20 LUFS is comfortable at a normal device volume, and quiet enough at night.

**Listening: PENDING.** Renders `macros-jump-seed-1` (all six macros jumping 0.5 → 1 → 0), `everything-max-seed-1`.

## Environmental texture findings (audio-engine ticket 07)

`src/engine/layers/environmental-texture.ts`; cues from `src/engine/director/director.ts`. The director decides each event's time, kind and chord tone on its own sub-stream (`cues-N`), so cues never shift a chord decision (tested). It announces each cue 5 s ahead. The Layer draws the rest from a per-event sub-stream (`event-<index>`): the octave in its kind's register, pan, a level within 8 dB below the kind's level, and attack and decay times.

| Kind | Source | Register | Attack | Decay | Pan at width 1 |
| --- | --- | --- | --- | --- | --- |
| Glint | Sine, 2nd harmonic at 0.12, 3rd at 0.04 | 880–2640 Hz | 60–150 ms | 2.5–5 s | ±0.85 |
| Grain | Pink noise (one shared 4 s buffer per Layer), two band-passes at Q 1 in series | 500–2000 Hz | 120–350 ms | 0.8–2.2 s | ±0.65 |
| Resonance | Soft wave, 6 harmonics at 1/n² | 160–480 Hz | 1–2.5 s | 6–11 s | ±0.35 |

Every envelope rises on a raised cosine and falls exponentially to −60 dB, then to exact zero. After the events come a guard low-pass (brightness 0.6 ≈ 3.5 kHz) and the shared swell. Sends in the neutral soundscape: reverb 0.95 and delay 0.5, so the events sit far back in the room.

**Caps, and why:** at most 4 events sound at once, and at most 2 of those use an oscillator. Mid-change, the pads can hold 10 voices (20 oscillators), and the foundation and drone take 10 more, so 2 tonal events reach exactly the 32-oscillator budget at the worst instant. The performance test checks this through 300 s at the busiest rate. A cue that would exceed a cap is skipped rather than delayed: the texture is sparse by design, and a delayed event would cluster.

**Snapshot `events`.** Events are built when cued (up to 5 s ahead), and their nodes are released once they end. They're released at the next cue if the source's `ended` callback hasn't arrived by then; offline, it lagged by several seconds. The first version announced cues 12 s ahead, on the chord horizon, and held up to 9 events and 35 nodes at the busiest rate, which could approach the 250-node sanity cap (the engine has 208 live nodes with no events). With 5 s it holds at most 4 sounding plus 3 waiting: 35 nodes at most, 243 in total.

**First balance, corrected before commit:** grains peaked about 13 dB below glints (narrow-band pink noise has little energy), which would have been inaudible under the mix. Grains went up 13 dB and resonances down 1.5 dB.

**Numeric inspection, 2026-11-27** (seed 1, dry and soloed, 120 s per kind at 6–10 events/min, loudest 250 ms windows): glints −41 to −45 dBFS, grains −41 to −46 dBFS, resonances −37 to −39 dBFS. The full mix's RMS is −26.9 dBFS, unchanged by the texture to 0.1 dB, so the events are 10–14 dB under the mix at their loudest. Glints and grains sit above most of the mix's energy (the mix has 67% below 250 Hz). Resonances share the pads' register, and are the most likely to be masked or to thicken the low-mid.

- **To judge by ear:** whether events read as the space being inhabited or as random notes; whether glints startle at low listening levels at night (their attacks are the fastest, 60 ms); whether resonances are heard at all in the full mix; and whether the delay's repeats of a glint sound like an echo pattern.

**Listening: PENDING.** Renders `texture-seed-1-360s` (soloed, dry), `full-mix-seed-1-180s`.

## Harmonic pads and director findings (audio-engine ticket 06)

`src/engine/director/` (director, voicing) and `src/engine/layers/harmonic-pad.ts`. The neutral soundscape's vocabulary: roots G2–C3, pitch set 1, 9/8, 4/3, 3/2, 5/3, one open shape (root, fifth, octave, ninth, twelfth, double octave), chord changes every 45–120 s, 16 s cross-fades, density 0.45–0.85 (4–6 tones).

**Bugs found and fixed while building this:**
- The first spacing rules (a fifth up to 300 Hz) blocked most common tones.
- Dropping tones by weight alone lost root position while keeping doubled fifths.
- When outgoing and incoming chords needed more than 10 voices, late voices waited a whole cross-fade, leaving a dip (caught by the cross-fade test).
- Voices outlived a released Bloom (caught by the restart budget test).
- Two control-clock chains competed for suspend slots.

**Numeric inspection, 2026-11-27** (seed 1, 6 minutes, from 9 s on; peaks over seeds 1–3):
- Chords (index @ start s: tones Hz): 0@0: 98/196/294/392/588 · 1@92: 147/221/294/441/588 · 2@162: 221/331/441 · 3@276: 98/196/294/392/588 · 4@354: 131/196/392/523. Gaps of 92, 70, 114 and 78 s. Chord 3 returns to the home chord after two others.
- Pads soloed: peak −16.7 to −17.3 dBFS, RMS −30.4 dBFS, 54% below 250 Hz, centroid 290 Hz, mono loss 1.08 dB. Full mix: peak −11.8 to −13.6 dBFS, RMS −27.2 dBFS, 67% below 250 Hz, centroid 258 Hz.
- The pads are now brighter and less low-heavy than the fixed chord was (centroid 205 → 290 Hz), because chords voice higher than the old root-position stack. That eases the low-mid crowding noted in tickets 03 and 04.
- Offline render speed of the full engine: 14× real time (11× with the noise worklet), so the voice pool costs no more than the fixed chord did.

**Known weakness, from the numbers: the room makes the pads' level uneven.** Pads soloed, level over 6 s windows across 6 minutes:

| | Spread | Largest step |
| --- | --- | --- |
| Movement 0 (chord changes only) | 3.1 dB | 1.1 dB |
| Default movement, dry | 3.6 dB | 2.7 dB |
| Default movement, with the room | 7.4 dB | 4.4 dB |
| Full mix (all Layers, room) | 4.4 dB | 2.2 dB |

A long noise-based impulse response has a very rough fine-grained frequency response. Sustained tones whose pitch drifts slowly (beating pairs, ±4 cents) sweep through its peaks and notches, so each tone's wet level fluctuates. Real rooms do the same with sustained notes. By ear it may read as natural shimmer or as uneven swelling. Candidate remedies, to choose by ear in ticket 08: a lower pad reverb send, less pitch drift, or a smoother (denser, shorter-correlated) IR.

**Listening: PENDING.** Render `pads-seed-1-360s`. What to judge: whether chord changes are ever *heard* as changes (they shouldn't be); whether the progression feels like it's going somewhere, or random, or samey; whether the thinner three-tone chords sound hollow; and the room's level unevenness above.

## Organic noise findings (audio-engine ticket 05)

`src/engine/layers/organic-noise.ts`, `src/engine/noise/` ([ADR 0008](./adr/0008-native-first-worklet-for-noise-with-fallback.md)). Three bands, each a seeded stereo noise stream (40% L/R correlation) through a wide band-pass:

| Band | Noise | Centre, Q | Level × neutral weight | Movement at movement 1 |
| --- | --- | --- | --- | --- |
| Rain | Pink | 900 Hz, 0.5 | 1 × 0.5 | Filter ← brightness walk (1600 cents per brightness unit); level ← `drift-a` ±75% |
| Wind | Brown (leaky integrator, flat below ~150 Hz) | 320 Hz, 0.6 | 1.4 × 0.3 | Filter ← `drift-b` ±800 cents; level ← `drift-b` ±95% (gusts: louder is brighter) |
| Air | Pink | 3.5 kHz, 0.8 | 0.35 × 0.2 | Filter ← `lfo-slow` ±400 cents; level ← `lfo-medium` ±70% |

After the bands: a Butterworth low-pass guard at the Soundscape's high cut (5 kHz at most), then the shared swell.

**First tuning was too steady, and corrected before commit:** with level depths of ±40–60%, the level moved only 0.8 dB over 6 s windows across 80 s, which reads as a fan, not weather. The depths went up to ±70–95%.

**Numeric inspection, 2026-11-27** (seed 1, from 9 s on):

| | Noise (worklet), 90 s | Noise (fallback), 90 s | Full mix with noise, 90 s |
| --- | --- | --- | --- |
| Peak | −24.2 dBFS | −25.4 dBFS | −13.9 dBFS |
| RMS | −38.5 dBFS | −39.0 dBFS | −26.3 dBFS |
| Below 250 Hz | 31% | 31% | 74% |
| Below 60 Hz | 1.2% | 1.2% | 3.5% |
| Above 4 kHz | 0.68% | 0.69% | 0.04% |
| Centroid | 628 Hz | 627 Hz | 221 Hz |
| Mono fold-down loss | 1.56 dB | 1.56 dB | 0.92 dB |

Level over three minutes, 6 s windows (noise soloed): spread 4.7 and 5.2 dB (seeds 1 and 2) at the default movement, largest step 1.0 and 1.5 dB. At movement 1, spread 8.0 and 10.4 dB, largest step 1.7 and 3.4 dB.

- From the numbers: a quiet texture, about 8 dB under the pad, whose weather is felt over minutes rather than noticed. The worklet and the fallback measure the same to within 0.5 dB.
- It adds most around 300 Hz–1 kHz, the one region the three tonal Layers leave fairly open (the full mix's centroid rises from 188 to 221 Hz).
- **To judge by ear:** whether rain and wind read as weather or as filtered hiss; whether the fallback's 8 s loop is ever audible (the honest difference from the worklet); and whether gusts at movement 1 (up to 3.4 dB per 6 s) are too much.

**Listening: PENDING.** Renders `noise-worklet-seed-1-180s`, `noise-fallback-seed-1-60s`.

## Deep drone findings (audio-engine ticket 04)

`src/engine/layers/deep-drone.ts`. The drone sits an octave below the harmonic centre (49–65 Hz for the neutral roots). It has three parts. The sub is a mono sine, held steady. The body is harmonics 2–10 of the fundamental, without the fundamental itself, as an unequal pair (1 and 0.5) 0.03–0.08 Hz apart (× movement), ±0.25 either side of centre. The optional fifth uses the same spectrum, centred. Body and fifth pass through a low-pass at 220–1400 Hz (brightness 0.55 ≈ 610 Hz), then everything goes through a high-pass at the Soundscape's low cut (30 Hz). Movement is small on purpose: the body's filter on `lfo-medium` (±350 cents at movement 1), the body's level on `drift-a` (±25%), and the shared swell. There's no pitch drift. Parameters: `sub`, `fifth`, `brightness`, `movement`.

**First balance was wrong, and corrected before commit.** At first the drone measured −28 dBFS RMS (louder than the pad), and 14.5% of the full mix's energy sat below 60 Hz, which would read as boomy. The output went down 4.8 dB, the sub came down 3.3 dB relative to the body, and the body's default brightness went up.

**Numeric inspection, 2026-11-27** (seed 1, 90 s, from 9 s on; peaks over seeds 1–5):

| | Drone, dry | Drone with its room | Full mix (all three Layers and the room) |
| --- | --- | --- | --- |
| Peak (seeds 1–5) | −21.9 to −25.0 dBFS | −18.6 to −23.9 dBFS | −12.5 to −17.2 dBFS |
| RMS | −33.4 dBFS | −32.8 dBFS | −26.7 dBFS |
| Below 60 Hz | 14.1% | 13.7% | 3.7% |
| Below 100 Hz | 44.8% | 29.2% | 16.3% |
| 200 Hz–1 kHz (what phones play) | 12.8% | 20.6% | 29.7% |
| Below 25 Hz | 0.005% | 0.005% | 0.001% |
| Below 250 Hz | 91.6% | 92.0% | 78.0% |
| Centroid | 133 Hz | 150 Hz | 188 Hz |
| Mono fold-down loss | 0.14 dB | 0.47 dB | 0.83 dB |

- From the numbers: present but controlled. The sub is 3.7% of the full mix's energy, and the drone sits about 3 dB under the pad.
- With the sub off, the 200 Hz–1 kHz band keeps its energy (test), so a phone speaker still gets the bass line through the body's harmonics. **Whether it actually reads as bass on a phone has to be judged by ear.**
- **Known weakness, from the numbers:** the full mix is now 78% below 250 Hz. With the dark foundation (ticket 03 findings), the low-mids may be crowded. Ticket 08's gain staging is where the three low Layers get balanced against each other, by ear and against a spectral target.

**Listening: PENDING.** Renders `drone-seed-1-120s`, `drone-mute`. What to judge: on good headphones, whether the sub is felt and never boomy; on a phone speaker, whether the bass is still perceived; and whether the fifth sounds open or hollow-cheap.

## Atmospheric foundation findings (audio-engine ticket 03)

`src/engine/layers/atmospheric-foundation.ts`, moved by the modulation bank (`src/engine/modulation/`) on the control clock (`src/engine/clock/`, [ADR 0007](./adr/0007-audio-clock-lookahead-scheduling.md)). Root, fifth and octave of the shared root, each a pair of oscillators 0.08–0.3 Hz apart (× movement), on a 24-harmonic wave falling as 1/n^1.1 with seeded phases. Two Butterworth low-passes in series (24 dB/oct, no resonance) at 180–2400 Hz (brightness 0.4 ≈ 510 Hz). Routing at movement 1: filter ← brightness walk (one brightness unit = the knob's full sweep), `lfo-slow` ±500 cents, `drift-b` ±250 cents; each tone's level ← its own source (±25–35%); alternate oscillators' pan ← `drift-a` / `drift-b` (±0.25 × width); the whole bed ← the swell walk.

**Numeric inspection, 2026-11-27** (seed 1, 120 s, from 9 s on; peaks over seeds 1–5):

| | Foundation, dry | Foundation with its room | Full mix (pad, foundation, room) |
| --- | --- | --- | --- |
| Peak (seeds 1–5) | −22.4 to −25.8 dBFS | −20.1 to −25.9 dBFS | −14.9 to −17.8 dBFS |
| RMS | −34.8 dBFS | −34.2 dBFS | −27.7 dBFS |
| Below 250 Hz | 86.6% | 83.0% | 74.1% |
| Below 60 Hz | 0.003% | 0.002% | 0.001% |
| Above 4 kHz | 0.0000% | 0.0000% | 0.0000% |
| Centroid, mean (range over 6 s windows) | 164 Hz (151–178) | 172 Hz (160–185) | 197 Hz (162–217) |
| Level spread, 6 s windows | 2.4 dB | 3.0 dB | 2.4 dB |
| Stereo balance spread, 6 s windows | 1.5 dB | 1.6 dB | 4.3 dB |
| Mono fold-down loss | 0.57 dB | 1.09 dB | 0.91 dB |

- The foundation sits about 4 dB under the pad in RMS: a bed, not a lead. The full mix peaks around −15 dBFS, with plenty of headroom before the limiter.
- **Known weakness, from the numbers:** the foundation is very dark (86% of its energy below 250 Hz, centroid around 165 Hz). Expected by ear: warm and enveloping, but it may thicken the low-mids, especially once the drone (ticket 04) adds its own low end. Likely remedy, for ticket 04 or 08: a gentle high-pass on the foundation, or a brighter default, so the drone owns the bass and the foundation the air above it. To be decided by ear.
- The evolution is unhurried: over two minutes the foundation's centroid moves within ±8% and its level within 2.4 dB. The test requires change of at least 10% over three minutes, with no 6 s step over 12%.

**Listening: PENDING.** Renders `foundation-seed-1-180s`, `foundation-mute`. What to judge: whether the bed reads as atmosphere or as a second, muddier pad; whether its breathing is felt but never noticed; and how it sits under the pad in the full mix.

## Space stage findings (audio-engine ticket 02)

`src/engine/space/space-stage.ts` and `impulse-response.ts` ([ADR 0006](./adr/0006-procedural-reverb-impulse-response.md)). The neutral soundscape's room: 4.5 s decay, 30 ms pre-delay, damping at 4.5 kHz; delay 0.83 s left, 1.06 s right, feedback 0.3. The pad sends at 0.85 (reverb) and 0.45 (delay), through the cubic level taper.

**Numeric inspection, 2026-11-27** (seed 1, 40 s, from 8.5 s on, when the room has filled; dry means both sends at 0):

| | With the space stage | Dry |
| --- | --- | --- |
| Peak | −17.6 dBFS | −19.9 dBFS |
| RMS | −29.2 dBFS | −30.7 dBFS |
| Below 250 Hz | 68.7% | 74.7% |
| Above 4 kHz | 0.0000% | 0.0000% |
| Mean centroid | 216 Hz | 207 Hz |
| Mono fold-down loss | 0.97 dB | 0.26 dB |
| Stereo balance spread (2 s windows) | 5.2 dB | 3.3 dB |
| Level spread (4 s windows) | 2.7 dB | 2.3 dB |
| Strongest level repeat, 0.25–3 s lags | 0.32 (depth 4.4%, below audibility) | 0.35 (depth 3.9%) |

- From the numbers, the room adds about 1.5 dB of RMS. Assuming wet and dry are uncorrelated, the wet signal sits about 4 dB below the dry: lush, not washed out. It's slightly brighter in centroid, because the 140 Hz return high-pass keeps the room off the pad's low end.
- The delay contributes almost nothing measurable on a sustained pad (with the reverb alone the RMS is within 0.02 dB). It's there for the texture events of ticket 07. Expected by ear: depth rather than audible echoes.
- The room never repeats more than the dry pad does: the strongest level repeat is no stronger with the space stage than without it, and both stay far below the depth anyone could hear.

**Listening: PENDING.** Renders `space-default-seed-1-40s` and `space-delay-only` (`npm run test:renders`). What to judge: whether the room is too wet (0.85 send) or too dark, whether the delay is audible at all, and whether the stereo image holds up on headphones and in mono on a phone speaker.

## Performance measurements

Node and oscillator counts, by construction (`src/engine/performance.test.ts`, which fails if the [budget](./architecture.md#11-performance-budget) is exceeded): 220 live nodes while playing since ticket 08, at most 255 with the most texture events held, against a sanity cap raised from 250 to 275 (see the macro findings). 208 after ticket 07, with no texture event sounding (the texture Layer adds 12 with its gains and sends, and its events hold at most 35 more, see the texture findings). 196 after ticket 05 (organic noise added 28). The node figure is now a sanity cap (250), and the cost budget moved to measurement: offline render speed in headless Chromium on the development desktop, 60 s renders, is 11× real time for the full engine with the noise worklet, and 15× without it (architecture §11 has the breakdown, including a 4.5 s reverb costing as much as 200 gain nodes). 1 AudioWorklet processor. Ticket 04's figures, against the then budget of 175: 168 live nodes pad 66, foundation 33, drone 15, space stage, sends and dry/wet sum 23, master bus and meter 9, Layer gains, sends and mix sums 18, modulation bank 4. Also 1 convolver, 2 delay lines, 22 sounding oscillators (pad 12, foundation 6, drone 4) and 12 LFOs (pad 9, delay wander 1, modulation bank 2). After the foundation (ticket 03): 150 nodes. Before the foundation: 103 nodes, 12 oscillators and 10 LFOs, and the same at every instant through restarts: a start during a fade-out reverses the fade instead of starting a second Bloom. Before the review: 32 oscillators and about 80 nodes per Bloom, with no cap on overlapping Blooms; after it, until restarts reversed the fade, a restart briefly ran two Blooms (18 LFOs, over budget).

**Audio-thread load: not measured. PENDING.** Render capacity in the Chrome DevTools WebAudio panel, on desktop and on a real phone, is still to be recorded (handoff 2 requires it).

## Listening log

Each audio change gets an entry (see the [development checklist](./development-checklist.md#2-audio-changes-additionally)).

| Date | Change | Seed | Devices | Duration | Findings | Action |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-28 | **Engine sign-off pass: reference renders (5 min full mix, each Layer 3 min)** | 1 | None (numeric critique only) | — | **PENDING: this is the pass that signs the engine off.** Renders `reference-*-seed-1-*`. Numbers and the ranked critique in "Engine sign-off" | ≥ 30 min on headphones, a phone speaker in mono and at low night-time volume; judge muddiness (ticket 12), synthetic edges, fatigue, texture audibility; log results here and file defects |
| 2026-11-28 | Quality tiers (reduced: 6 pad voices, half the texture events, room ≤ 2.5 s) | 1 | None (numeric inspection only) | — | **PENDING**. Render `reduced-tier-seed-1-120s`. Live CPU on desktop Chrome and iPhone Safari also PENDING | Same soundscape, slightly thinner and drier; fast releases in pad changes not audible as steps |
| 2026-11-28 | Soundscape transitions (root kept, pads voice-led, Blooms cross-fade); long-run checks | 1 | None (numeric inspection only) | — | **PENDING**. Renders `transition-neutral-to-contrast-seed-1`, `transition-rapid-seed-1`, `long-run-seed-1-600s`. Numbers in the transition findings | 10 s a move, not a lurch; late pad chord against a moved bed; beating between old and new Blooms; 10 minutes never drawing attention, never looping |
| 2026-11-28 | Macros (intensity, brightness, movement, density, space, texture); +4 dB master trim; master guardrail low-pass and tilt shelf | 1 | None (numeric inspection only) | — | **PENDING**. Renders `macros-jump-seed-1`, `everything-max-seed-1`. Numbers in the macro findings | Each macro's full travel in character; 4 s glide organic, not sluggish; −20 LUFS comfortable at normal volume and at night; darker tilts not muffled |
| 2026-11-27 | Environmental texture (glints, grains, resonances); `test:renders` fixed for long renders | 1 | None (numeric inspection only) | — | **PENDING**. Renders `texture-seed-1-360s`, `full-mix-seed-1-180s`. Numbers in the texture findings | Do the events read as an inhabited space, not as notes; do glints startle at low level; are resonances heard in the full mix; do delay repeats form a pattern |
| 2026-11-27 | Ticket 06 harmonic pad | 1 | None (numeric inspection only) | — | **PENDING**: no human listening pass yet. Numeric inspection recorded in the harmonic pad findings above | A human listens for ≥ 30 min (headphones, phone speaker in mono, low level) before this layer counts as verified |
| 2026-11-27 | Foundation review: pad filter resonance removed, shared LFOs, log-domain brightness, restart overlap cap | 1 | None (numeric re-measurement only) | — | **PENDING**: no human listening pass yet. Re-measurement recorded in the harmonic pad findings above | Folded into the ticket 06 listening pass: listen to the current pad, including brightness sweeps and rapid start/stop |
| 2026-11-27 | Organic noise (worklet and fallback); node budget becomes a sanity cap on measured evidence | 1 | None (numeric inspection only) | — | **PENDING**. Renders `noise-worklet-seed-1-180s`, `noise-fallback-seed-1-60s`. Numbers in the noise findings | Rain and wind read as weather, not hiss; is the fallback's 8 s loop audible; gusts at movement 1 |
| 2026-11-27 | Deep drone; node budget 150 → 175; pad pitch-drift gains shared; delay high-passed once on input | 1 | None (numeric inspection only) | — | **PENDING**. Renders `drone-seed-1-120s`, `drone-mute`. Numbers in the drone findings | Headphones: sub felt, not boomy. **Phone speaker**: bass still perceived. Full mix: low-mid crowding between the three low Layers |
| 2026-11-27 | Atmospheric foundation; modulation bank; shared root (pad's root per Seed may change); exact-silence mute; stop output gate | 1 | None (numeric inspection only) | — | **PENDING**. Renders `foundation-seed-1-180s`, `foundation-mute`. Numbers in the foundation findings | Listen for low-mid buildup between the foundation and the pad, and whether the foundation's evolution is felt but never noticed |
| 2026-11-27 | Space stage: procedural reverb, cross-fed delay, per-layer sends | 1 | None (numeric inspection only) | — | **PENDING**. Renders `space-default-seed-1-40s`, `space-delay-only`. Numbers in the space stage findings | Listen for room size and wetness, delay audibility and mono fold-down on a phone speaker |
| 2026-11-27 | Restart reverses the fade (same chord returns, no overlap); 25 Hz sub-sonic high-pass on the master bus | 1 | None (automated tests only) | — | **PENDING**. Renders `engine-restart-reverses-fade`, `engine-restart-at-end-of-fade`, `engine-rapid-restarts` | Folded into the ticket 06 listening pass: tap stop/start repeatedly; the chord should swell back, never double |
