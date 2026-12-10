# AURA

AURA is a personal, local-first generative ambient audio instrument. It generates continuously evolving soundscapes in the browser and gradually adapts them to one listener's preferences, without any data leaving the device.

## Listening experience

**Mode**:
One of AURA's designed sound environments: Deep Focus, Relax or Sleep (Creative was removed, ADR 0023). Each has its own harmonic vocabulary, frequency profile, modulation character, textures and variation ranges.
_Avoid_: Program, scene, channel, "focus music"

**Mode definition**:
The designed character a Mode declares as data: its harmonic vocabulary, frequency profile, modulation character, texture selection, layer emphasis, variation ranges, scene set and macro mappings. A Preset references a Mode definition and fixes or narrows its ranges and weights.
_Avoid_: Mode config, patch, template, genre

**Transition**:
The designed change between two Modes: a 10–20 s crossfade that moves the harmony by voice-leading while layers, spectral balance and space crossfade. The engine runs it internally; it is never a cut or a UI-coordinated fade.
_Avoid_: Crossfade (the technique, not the product behaviour), switch, morph

**Soundscape**:
The sound the listener actually hears at a given moment: a Mode, shaped by Parameter values and the Profile, as it unfolds from a particular seed.
_Avoid_: Track, song, playlist, mix

**Preset**:
A saved, named starting point within a Mode, made of Parameter values and variation ranges as plain data. It defines the space a Soundscape evolves within, not a fixed sound.
_Avoid_: Patch, favourite (a favourite is a Preset the listener has marked), snapshot

**Further Soundscape**:
A Preset beyond its Mode's flagship (the default), such as Soft Noise in Deep Focus. It plays within its Mode's limits and may bring its own Scenes (ADR 0018). `PRESETS` lists every Preset; `FLAGSHIP_PRESETS` only the four defaults.
_Avoid_: Variant, sub-mode

**Designed Soundscape**:
A Further Soundscape made with the soundscape tool (ADR 0024): designed as a Composition Manifest in `soundscapes/`, compiled to a `*.aura.json` file the app finds by itself, with its own title, icon, words and category. Today it is a Nature scene: a fixed mix of up to four Nature sources, the music Layers silent.
_Avoid_: Custom soundscape, user soundscape (listeners don't make them), track

**Recipe**:
The source of a designed Soundscape (ADR 0026), `soundscapes/<id>/recipe.json`: its category, title, icon and words, and any of a bed, a beat, a Nature scene (a Composition Manifest beside it) and recorded lanes. The soundscape tool compiles it into what the app plays.
_Avoid_: Preset file, template

**Recorded lane**:
One recorded set playing in a Soundscape (ADR 0026): a `sequence` lane re-orders phrases or bed clips with cross-fades; an `events` lane scatters one-shots in time, pitch, level and place. A Soundscape may have several.
_Avoid_: Stem (the older word, ADR 0025), track, loop

**Composition Manifest**:
The nature-soundscape-designer skill's JSON design for a place: its layers, sources, gains, ecology and timeline. The design's source of truth; AURA compiles it, and plays what its engine can (the compiler says what it can't).
_Avoid_: Preset file (that is the compiled `*.aura.json`)

**Nature scene**:
A designed Soundscape's own Nature mix (`NatureScene`). While it plays it replaces the listener's Nature blend, which is kept and returns afterwards.
_Avoid_: Blend (that is the listener's marker on the grid)

**Preview**:
Trying a Soundscape from the explorer while something plays: it cross-fades in without becoming the listener's choice. Keep makes it the choice; going back, or leaving the explorer, cross-fades back to what was playing.
_Avoid_: Audition (that is the developer's listening renders), sample

**Session**:
One continuous period of listening, from start to stop (or the sleep timer ending), recorded with its Mode, listening time, seed and any feedback. A pause followed by play within the pause grace (a minute) continues the same Session; its duration counts listening time, not the pauses.
_Avoid_: Play, listen, track history

**Sleep timer**:
An optional timer, set through the facade and scheduled on the audio clock, that ends a Session by starting a Wind-down. It can be cancelled or extended at any time without a jump.
_Avoid_: Countdown, alarm, auto-off

**Wind-down**:
The final phase of a Sleep timer: several minutes, scaled to the timer's length, in which level falls to silence while the top end lowers and modulation slows. It ends in true silence and stops the engine.
_Avoid_: Fade-out (a Wind-down changes the sound, not just its level), shutdown

**Profile**:
Short for Personal sound profile (see Personalisation): the listener's locally stored, inspectable record of learned preferences that biases how Soundscapes are generated.
_Avoid_: Account, user model, personalisation data

## Personalisation

**Preference dimension**:
One of the characteristics personalisation can learn: intensity, movement, brightness and density (continuous, each learned as a direction from less to more), plus a weight per texture. A fixed vocabulary shared with sound design.
_Avoid_: Setting, attribute, feature

**Preference bias**:
What personalisation hands the engine for one Mode: a bounded lean per preference dimension (and, later, texture weights and anchors). The engine scales it by the Mode's own caps and applies it through the macros' slow glides. A zero bias is the designed sound exactly.
_Avoid_: Recommendation, adjustment, user settings

**Personal sound profile**:
The listener's learned preferences per Mode, derived as a deterministic fold over the stored event log at a given time. It can always be recomputed, inspected, exported or reset.
_Avoid_: User model, AI profile, taste graph

**Soundscape fingerprint**:
A compact snapshot of the audible state at a moment: Mode, Seed, the position of each preference dimension, and the active textures with their levels. Ratings, favourites and anchors store fingerprints, never engine internals.
_Avoid_: Snapshot (the engine's full read-only state), preset

**Anchor**:
The fingerprint of a soundscape the listener rated highly, which the generator drifts back towards only occasionally, so a liked combination is preserved without the sound collapsing into one repeated state.
_Avoid_: Favourite (a favourite is saved explicitly), bookmark

**Signal**:
One stored piece of evidence about the listener's preferences (directional feedback, a control adjustment, a rating, a favourite, a session's length), each with a documented weight.
_Avoid_: Event (the stored record; a signal is what it means), metric

**Exploration floor**:
The minimum share of a Mode's designed variation that personalisation always leaves open, so learning can narrow how a Mode wanders but never stop it wandering.
_Avoid_: Minimum, randomness

## Local-first

**Local Store**:
The one place AURA keeps data, on this device only: IndexedDB where the browser allows it, otherwise an in-memory twin with the same contract that keeps nothing after the page closes. It holds the signals, sessions, favourites, learning settings and the interface's preferences, and reports its own status. Nothing else touches IndexedDB.
_Avoid_: Database (an implementation detail), cache, cloud

**Audio Lifecycle controller**:
The one module that owns the live audio context and the engine (`src/app/engine-host.ts`): it unlocks audio inside the first tap, notices when the browser or system stops the sound, recovers a closed context, and reports a single Playback state. Distinct from a Session, which is a stretch of listening.
_Avoid_: Player, audio manager

**Playback state**:
What the listener is hearing, as the lifecycle reports it: idle, starting, playing, pausing, paused, interrupted (a tap resumes), device-changed or unavailable. The interface renders playback from it alone, so it never shows "playing" over silence.
_Avoid_: Status, isPlaying

**Device-change policy**:
What happens when headphones or speakers change while AURA plays: pause (the default, ADR 0016), fading to a "device changed" state that a tap resumes; or keep playing. The listener's choice, kept with their preferences.
_Avoid_: Output routing, sink

**Export file**:
One readable, versioned JSON file holding everything in the Local Store, made only when the listener asks, and the only way data moves between devices. An import checks it completely, previews it and replaces the data only after confirmation.
_Avoid_: Backup (it is one, but not automatic), sync

## Audio engine

**Engine facade**:
The single public interface to the audio engine (start, stop, set mode, set layer level, set parameter, state snapshot, dispose). It's the only part of the engine that the UI, personalisation and tests use.
_Avoid_: Audio manager, player, engine API, AudioService

**Layer**:
An independently controllable sound source in the engine (for example atmospheric foundation, harmonic pad, drone, organic noise, environmental texture, pulse) that implements the layer contract and feeds the mix bus.
_Avoid_: Track, voice (a voice is one sounding oscillator inside a Layer), stem, channel

**Pulse**:
The one Layer allowed to be rhythmic (ADR 0019): an optional, steady, soft beat on a sixteenth-note grid, off unless a Preset or the listener turns it up. Its hits are recordings (ADR 0022) in one of two kits, hand percussion or a drum machine (Deep Focus); the rhythm is generated. Called "Beat" in the app.
_Avoid_: Drums, metronome, binaural beat (not rhythmic, and not part of the Pulse)

**Style**:
One kind of beat the Pulse can play (Heartbeat, Soft pulse, Minimal): a one-bar pattern of synthesised voices and its own tempo range.
_Avoid_: Preset (a Preset is a whole Soundscape), groove, kit

**Bloom**:
One start's worth of a Layer's sound: the graph a Layer builds when it starts, which fades in, lives, and on stop fades out and releases itself. A start during a fade-out reverses that Bloom's fade from its current level, so a restart never cuts sound off and a Layer never sounds two Blooms at once.
_Avoid_: Voice (one sounding oscillator), instance, note

**Space stage**:
The shared acoustic space after the Layers: one reverb (a convolver with a procedurally generated impulse response) and one subtle cross-fed stereo delay, both filtered on the return. Each Layer feeds it through its own `reverb-send` and `delay-send` Parameters, after its level. The return fades with the Layers, so a stop silences the tails too.
_Avoid_: Effects chain, FX bus, reverb (the reverb is one part of it)

**Nature blender**:
The listener's blend of literal outdoor sounds (ADR 0021): nine sources on a 3×3 grid and one marker, whose four neighbouring sources blend on equal-power curves. A synthesised source is a Bloom on the Nature bus; a recorded source is its imported piece's manifest player. The bus sums in beside the Layers, after the space stage. Since soundscape-library ticket 05 it is the one control of the Nature Soundscape (in Relax), not an overlay under the music: the marker moves that Soundscape's Nature scene. The cells are labelled Lake, Leaves, Morning, Fire, Wind, Rain, Night, Thunder and Ocean; the source ids keep their original names. Where the marker was left is remembered.
_Avoid_: Ambience layer, soundscape (a Soundscape is the Mode's music), environmental texture (that is a Layer)

**Worklet fallback**:
The native source a Layer uses when its AudioWorklet module isn't loaded or is disabled, and which must sound the same: for organic noise, seamlessly looping buffers from the same generators. The snapshot says which path is active.
_Avoid_: Degraded mode, legacy path

**Parameter**:
A named, typed control of the engine with a unit, a safe range, a default and a smoothing time. Values outside the range are clamped and every change is ramped.
_Avoid_: Setting, knob, option, property

**Macro**:
A high-level control a listener shapes the whole soundscape with, 0–1 with 0.5 meaning exactly as designed: Intensity, Brightness, Movement, Density, Space and Texture (the balance of noise and texture events against the tonal Layers). The engine maps each onto many internal values (Layer gains, brightness, modulation depth, the director's density and event rate, the room sends) on top of the Layer levels and Parameters, never by changing them. How far each reaches is Soundscape data, so each Mode narrows its macros to stay in character. Set through the facade's `setMacro`; the product surfaces Intensity, Movement and Texture (handoff 5).
_Avoid_: Amount, knob, slider (the UI control, not the concept)

**Master bus**:
The final stage of the signal path: master gain with deliberate headroom, then the safety limiter, then the output, with a meter tap.
_Avoid_: Output chain, main mix, master channel

**Safety limiter**:
The last-line-of-defence limiter on the Master bus that keeps output below the ceiling. Gain staging is designed so that it's normally inactive.
_Avoid_: Compressor (the node used to implement it, not its role), clipper

**Ceiling**:
The maximum sample peak AURA may ever output (−1 dBFS).
_Avoid_: Max volume, threshold

**Quality tier**:
How much the engine may spend on sound: `full` (as designed) or `reduced` (fewer pad voices, each with one panner, sparser texture events, and the algorithmic room in place of the convolver) for low-powered devices, so they stay clean rather than crackle. Battery saver selects `reduced`, and is on by default on phones and tablets. Chosen through the facade; it changes how thin or dry the sound is, never which soundscape plays.
_Avoid_: Quality setting, performance mode, low-power mode

**Random source**:
The seeded pseudo-random generator, injected into the engine, from which every generative choice is drawn. Each Layer gets its own labelled sub-stream.
_Avoid_: RNG (in prose), Math.random, noise (noise is a sound)

**Seed**:
The number that fully determines a Random source's sequence. The same seed and the same calls give a sample-identical render.

**Generative director**:
The engine component that makes the slow musical decisions: which chord comes next (a weighted choice over the Soundscape configuration's pitch set and chord shapes, favouring shared tones and fourth/fifth moves, never one of the last two chords), when (jittered intervals within the chord-change range) and how dense (a bounded walk). It announces each change ahead of time on the control clock so the pads can cross-fade into it.
_Avoid_: Sequencer, composer, AI

**Conductor**:
The engine component that moves a Soundscape between designed Scenes over long sessions. It chooses the next Scene by weight, excludes the last two or three, varies the dwell time inside the Mode's range, and ramps every change over tens of seconds. It owns scene-level evolution; the Generative director owns harmony.
_Avoid_: Sequencer, arranger, song structure

**Scene**:
A designed state of a Soundscape — voicing, texture mix, filter targets, modulation depth and layer balance — that the Conductor holds for a dwell time before ramping to another. Scenes are close neighbours within a Mode, not sections.
_Avoid_: Section, movement, part, preset

**Voice**:
One sounding chord tone in the harmonic pads: a slowly beating pair of oscillators with its own pan, level drift and envelope, taken from a pool with a fixed maximum. A tone common to two chords keeps its voice through the change; others fade out while new ones fade in.
_Avoid_: Note, partial (a partial is a component of a spectrum), Layer

**Texture event**:
One short, soft sound in the environmental texture Layer: a tonal glint, a filtered grain of noise or a distant resonance. The generative director cues it (when, which kind, which tone of the chord sounding then); the Layer draws its octave, pan, level and envelope and plays it with a gentle attack and a natural decay, then releases its nodes. A small cap limits how many sound at once.
_Avoid_: Note, hit, trigger, one-shot, sample

**Harmonic centre**:
The tonal root every Layer plays in, chosen engine-wide from the Soundscape configuration's roots by the Seed, so no two Layers disagree about the key. The foundation and drone hold it as a pedal while the generative director moves the pads' chords around it.
_Avoid_: Key (in code), tonic, base note

**Modulation bank**:
The engine's shared sources of slow movement (slow LFOs, smoothed noise, and bounded random walks for brightness and swell within the Variation ranges). Each Layer routes them to its own parameters through a routing table of depths.
_Avoid_: LFO bank (it's more than LFOs), mod matrix

**Control clock**:
The engine's scheduler for slow generative decisions. It wakes a few times a second on the audio clock and schedules parameter automation ahead of it, from values on a fixed time grid: driven by a silent source's `ended` event when live, and by render suspension when offline.
_Avoid_: Ticker, game loop, transport

**Soundscape configuration**:
The typed data that describes a Soundscape's materials and movement: harmonic vocabulary (roots, pitch set, chord shapes, voicing register, chord-change timing), frequency profile, modulation character, texture selection, Variation ranges, starting Layer values and space. Sound design writes one per Mode as a partial input. The engine validates it into a complete, engine-safe configuration (every value clamped, never rejected), and the snapshot reports it. Called "Soundscape" in code.
_Avoid_: Preset (a Preset is a listener's saved starting point), patch, scene, mode config

**Variation range**:
The designed bounds within which a generative value may wander, and how fast at most (a minimum, a maximum and a largest change per minute), set per Soundscape configuration. Every generative decision draws within one, through the controlled-randomness helpers (bounded random walk, weighted choice without immediate repeats, smoothed value noise, jittered intervals).
_Avoid_: Randomness, jitter

## Verification

**Render harness**:
The test utility that drives the Engine facade on an offline audio context with a fixed Seed, renders N seconds faster than real time, and returns the samples for assertion or WAV export.
_Avoid_: Test player, mock engine

**Listening pass**:
A deliberate, recorded critical-listening session on real playback devices, required for any audio change alongside the automated checks.
_Avoid_: Sound check, QA listen
