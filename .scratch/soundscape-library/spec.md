# Spec: The Soundscape library (categories, icons, per-Soundscape controls)

Status: needs-triage

Source: the listener's request of 2026-11-30, governed by `instruction.md`. Builds on the Mode catalogue (`src/engine/modes/catalogue.ts`), Further Soundscapes (ADR 0018), the Colour control (`src/app/listening/colour.ts`), the Nature blender (ADR 0021) and the Pulse (ADRs 0019, 0022). Decisions recorded in [ADR 0023](../../docs/adr/0023-a-library-of-soundscapes-each-with-its-own-controls.md).

## Problem Statement

AURA plays one flagship Soundscape per Mode, with a couple of extras hidden in the explorer. Every Soundscape shares the same generic Sound controls, plus whichever special control happens to apply (the Colour slider only for Soft Noise), and the Nature blender floats above all of them as a global overlay. So the app reads as "four moods with knobs", not as a library of distinct, designed places to go. A listener can't see at a glance what there is to play, and a Soundscape can't offer the one control that makes it what it is.

## Solution

- **Categories on the home screen: ADHD, Sleep, Focus, Relax.** Each is a Mode. Tapping one opens its Soundscapes as a grid of icons.
- **Every predefined Soundscape has its own icon and name**, and when opened shows **only the controls it declares**. Soft Noise gets a Colour field: a 2D picker with a draggable icon that chooses which noise colours (frequency bands) are in the mix. Nature gets only the Nature blender. A music Soundscape gets the macros that suit it (and the beat controls where it has a Pulse).
- **Nature becomes a Soundscape, not an overlay** (ADR 0023 amends ADR 0021). It plays the nine synthesised sources with no music Layers. The global overlay is retired.
- **Recorded music is allowed as re-sequenced stems.** Phrases composed with the music skill are exported as short stems; the engine shuffles and cross-fades them on a seeded schedule over a generative bed, so nothing loops audibly. Recorded nature sounds are used only for a source that fails the synthesis listening bar (ADR 0021's existing rule).

## Category ↔ Mode

| Category | Mode id | Notes |
| --- | --- | --- |
| ADHD | `adhd` (new) | Beats-forward focus: the Pulse is on by default. Copy must pass `CLAIM_WORDS`: no claims about attention, brains or symptoms. |
| Sleep | `sleep` | Keeps the sleep timer and fade-out. |
| Focus | `deep-focus` | Label changes from "Deep Focus"; the id stays, so stored data still resolves. |
| Relax | `relax` | |

**Open: Creative.** It isn't in the category list. Recommendation: keep its Mode definition in the engine, hide it from the home screen, and keep stored sessions and favourites that reference it playable. Revisit once ADHD exists (Creative's wider palette may become an ADHD or Focus Soundscape).

## Per-Soundscape controls

A Preset declares its controls as data, e.g. `controls: [{ kind: 'colour-field', … }]` or `[{ kind: 'nature' }]`. Sound controls renders exactly the declared list, in order; there is no fallback to "all controls". Each control's value is remembered per Soundscape (the Colour control already does this) and applied as an override whenever that Soundscape starts.

Initial control kinds:

- `macros`: a subset of Intensity, Movement, Texture.
- `beat`: the existing beat controls, for Soundscapes with a Pulse.
- `colour-field`: replaces the Colour slider. Recommended design: reuse the Nature grid geometry (`src/engine/nature/grid.ts`): noise colours on a grid (e.g. brown, pink, white plus band-limited variants), one marker, four neighbours blended on equal-power curves. One tested blend model, two UIs.
- `nature`: the Nature blender.
- `sleep-timer`: Sleep's timer and fade-out.

## User stories

1. As a listener, I want to tap Sleep, Focus, Relax or ADHD on the home screen, so that I start from what I want to do.
2. As a listener, I want each category's Soundscapes shown as icons with names, so that I can see what there is and pick by feel.
3. As a listener, I want a Soundscape to show only the controls that matter to it, so that the screen stays calm and each control means something.
4. As a listener of Soft Noise, I want to drag an icon across a colour field to choose which noise frequencies I hear, so that I can tune it to my room and ears.
5. As a listener of Nature, I want only the nature blender, so that I'm placing myself somewhere, not adjusting music.
6. As a listener, I want my last setting for each Soundscape remembered, so that it sounds the way I left it.
7. As a listener, I want recorded-music Soundscapes that never audibly repeat, so that a long session doesn't become a loop.
8. As a listener who used the old Nature overlay, I want my blend carried over into the Nature Soundscape, so that I don't lose it.

## Out of scope

- A Move/activity category.
- Cross-device sync, downloads of extra packs.
- Personalisation learning from the new controls (it keeps learning from ratings, choices and durations; the per-Soundscape controls are remembered, not learned, for now).

## Risks

- **Offline size.** Recorded stems must be precached. Budget: set per Soundscape in ticket 06 before composing, measured in `e2e/precache`.
- **Loudness.** Stems are normalised to the Mode's loudness target at build time and still pass through the master bus and limiter.
- **Identity drift.** A library of many thin Soundscapes is worse than four strong ones (`instruction.md`). Each new Soundscape passes the same acceptance and listening bar as the flagships before it appears in a grid.
