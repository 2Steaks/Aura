# When AURA can't play it yet

Offer the nearest first. Build only when the owner asks, and then as AURA builds everything: data
before code, an ADR for a new kind of sound, tests that hold it to the same limits, the docs and the
changelog, `npm run verify`.

## A Pulse Style

A Style is a one-bar pattern on a sixteenth grid plus a tempo range, in `STYLES` in
`src/engine/layers/pulse.ts`, its name added to `PULSE_STYLES` (the order is the stored index: append,
never reorder). Voices are those the kits have (thump, kick, shaker, tick, tone); a pattern needing a
new voice (a clap, an open hat) needs that voice in every kit's spec too. `pulse.test.ts` then holds
the new Style to everything the others meet (on the grid, peaks, clicks, top end, recorded as loud as
synthesised) by itself. A Style is listener-facing (the Beat controls list it): give it copy in
`STYLE_COPY` (`SoundControls.tsx`), by sound only. ADR when it changes what the beat is (ADR 0019).

## A nature source

ADR 0021's rule: synthesis first, a recording where synthesis fails the owner's listen (ticket 07).
A synthesised source is a Bloom builder in `src/engine/nature/`, a cell on the 3×3 grid (which is
full: a tenth source means a bigger grid, a design decision), calibrated to −22 LUFS alone and held by
`nature.test.ts`. Usually the better answer is a recorded lane: no engine change at all.

## A recorded lane mode

`sequence` and `events` live in `src/engine/recorded/recorded-bus.ts`. Another mode (a loop locked to
the Pulse's tempo, sounds that answer each other) is engine work with an ADR, scheduled on the control
clock like the others, tested in `src/engine/recorded.test.ts` for order, rates, clicks, stop and
release.

## A control

`SOUNDSCAPE_CONTROLS` in `src/engine/modes/mode-definition.ts`, rendered by `SoundControls.tsx`, its
value remembered per Soundscape. Listener-facing copy, an accessibility path (keyboard, screen
reader), and a phone check recorded as pending.

## A category

The four are the owner's product decision (ADR 0023). A new one is a Mode: everything ticket 04 did
for ADHD. Ask, don't build.
