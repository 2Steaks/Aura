---
Status: accepted
---

# The conductor and scene model for long-form evolution

Each Mode's long-form evolution is driven by a **conductor** that moves the Soundscape between a
small set of designed **scenes**. Scenes are states of voicing, texture mix, filter targets,
modulation depth and layer balance. The conductor chooses the next scene by weight, excludes
recently used scenes, varies the dwell time inside the mode's range, and ramps every change over
tens of seconds.

## Context

A generative ambient sound must not loop audibly over hours, and it must not sound random. The
obvious approaches each fail in a different way:

- **A fixed patch with LFOs.** Every parameter returns to the same place; the listener learns
  the cycle. The longer they listen, the more it sounds like a loop with a slow LFO.
- **Continuous random walks on every parameter.** Never repeats, but has no compositional
  identity: it wanders, and over hours it drifts into states that were never designed (too
  bright, too dense, harmonically odd).
- **A fixed sequence of sections.** Audible as a structure; the listener can predict what comes
  next, which is the opposite of "unobtrusive".
- **A full generative system with rules.** More expressive, but hard to keep inside the Mode's
  character and much harder to tune by ear.

Scenes sit between these: they are designed states (so every state is in character), chosen
generatively (so the order doesn't repeat), and held long enough that the listener experiences
states rather than a sequence of events.

## Considered options

- **Weighted scenes with non-repeating memory and long ramps (chosen).** Every state is
  designed; the order is unpredictable; the last two scenes are excluded so a cycle cannot
  establish; dwell times vary; changes are slow enough to be noticed only in hindsight.
- **Random walks inside a single state.** Rejected as the primary mechanism: no designed
  contrast between states, and drift can accumulate outside the intended character. (The
  engine's modulation bank retains bounded walks for fine movement inside a scene.)
- **Fixed scene sequences.** Rejected: predictable and audibly sectional.
- **Generative rules or a grammar.** Rejected for now: over-engineered for four modes, hard to
  tune, and not needed to meet the no-loop requirement.

## Consequences

- Mode definitions and Presets declare their scenes, scene weights, dwell-time ranges and ramp
  lengths. These are data; the behaviour lives in the engine, so handoff 4 can bias weights
  without engine changes.
- The conductor is separate from the generative director. The director owns chord choice and
  timing; the conductor owns scene-level change. The glossary records both terms.
- The last two scenes are excluded from selection, and dwell times are jittered, so no fixed
  cycle can form. Every Mode therefore has at least four Scenes; with three, excluding two
  would force a repeating three-scene cycle. The no-repetition check and long-render
  listening verify this at the output.
- Scene changes are ramps, not switches; every change is long relative to its audible effect
  (20–90 s depending on mode). No scene change may produce a click, a loudness jump or a
  momentary harmonic clash.
- Scenes are close neighbours within a mode, not sections. If a scene change is obvious when
  listening, the scene or the ramp is wrong.
- Personalisation (handoff 4) may later adjust scene weights and macro defaults; it must not add
  scenes or push dwell times outside the Mode's designed ranges.
