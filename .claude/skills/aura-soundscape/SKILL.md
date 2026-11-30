---
name: aura-soundscape
description: Design, audition, tweak and add a nature Soundscape to AURA, with its own title, icon and category. Use when the user wants a new soundscape in the app, wants to hear or adjust one, or mentions the nature-soundscape-designer skill in AURA. Wraps that skill with AURA's compile, render and levelling tool.
---

# AURA soundscapes

A Soundscape in AURA starts as a **Composition Manifest** written with the
`nature-soundscape-designer` skill. AURA's soundscape tool compiles it into the small file the app
plays, renders it through AURA's own engine so the user hears exactly what ships, and levels its
loudness with its Mode. See ADR 0024 (`docs/adr/0024-designed-soundscapes-compiled-from-a-manifest.md`).

```
soundscapes/<id>.manifest.json          the design (source of truth, committed)
  └─ npm run soundscape -- <manifest>   check → compile → render → level
       ├─ src/engine/modes/soundscapes/<id>.aura.json   what the app plays (committed, never hand-edited)
       └─ renders/soundscape-<id>.wav                   the preview (gitignored)
```

## The loop

1. **Design.** Load the `nature-soundscape-designer` skill and write the manifest to
   `soundscapes/<id>.manifest.json`, following that skill's process (brief, ecology, layers).
   Add AURA's block (below). Prefer `procedural` sources with the generators AURA can play.
2. **Compile and render.** `npm run soundscape -- soundscapes/<id>.manifest.json`
   (add `--seconds 300` for a longer listen). It prints how each layer maps to an AURA source,
   what can't play, the final mix, loudness, peak and bands. It levels the loudness itself and
   writes the gain back into the manifest.
3. **Listen.** Run the same command with `--listen` to play the render (macOS), or run
   `npm run dev` and choose it from Menu → Soundscapes. Only the user can judge it: ask them what
   they hear. Don't call it good on the numbers alone.
4. **Tweak.** Translate what they say into manifest edits, then go back to step 2. Useful moves:
   - balance: a layer's `gainDb` (layers on one source sum by power);
   - remove or force a source: `"x-aura-source": "none"` or a source id on the layer;
   - a different place or time: rewrite the layers, not just their gains.
5. **Finish.** When the user is happy: `npm run verify` (the acceptance tests hold every
   designed Soundscape to its Mode's loudness and nature's spectral profile, and check that the
   compiled file matches its manifest), then commit the manifest and the `.aura.json` together,
   with a CHANGELOG line.

## AURA's block in the manifest

```json
"extensions": {
  "aura": {
    "category": "relax",
    "title": "Rain on Leaves",
    "icon": "rain",
    "description": "Steady rain on a broadleaf canopy, wet leaves moving in a soft breeze.",
    "gainDb": 0
  }
}
```

- `category`: `focus`, `adhd`, `relax` or `sleep`. (ADHD plays in Deep Focus until it has its own Mode.)
- `title`: at most 32 characters, as the listener sees it.
- `icon`: one of the names in `src/app/components/soundscape-icons.ts` (birds, brook, rain,
  leaves, wind, thunder, bonfire, crickets, waves, moon, sun, dawn, forest, mountain, noise,
  pulse). A new icon is a new path entry there, on the 24-unit grid, stroked.
- `description`: how it sounds, never what it does for the listener. No claims about focus,
  sleep, stress, the brain or health (`CLAIM_WORDS` in `src/app/copy.ts`; a test enforces it).
- `gainDb`: leave at 0; the tool sets it.

## What AURA plays today (stage 1)

AURA synthesises nine nature sources: **birds, brook, rain, leaves, wind, thunder, bonfire,
crickets, waves**. A Soundscape is a fixed mix of at most **four** of them, each with its own
built-in variation, so it never loops. Layers are matched like this:

| Manifest | AURA source |
|---|---|
| `x-aura-source` on the layer | that source (or `none`: left out) |
| generator `rain`, `drips` | rain |
| generator `stream` | brook |
| generator `surf` | waves |
| generator `wind` | wind |
| generator `leaf-rustle` | leaves |
| generator `insect-chorus`, `insect-chirp` | crickets |
| otherwise, words in the name, description or species | e.g. owl → birds, sea → waves |

Not yet heard: timeline phases, event schedules, spatial placement, per-layer EQ, and recorded or
generated assets (birdsong by species, animals, intrusions like traffic). The tool lists every
layer it can't play. Tell the user plainly when the design leans on something AURA can't play
yet, and design around it instead of promising it. Recorded material is planned
(soundscape-library tickets 06 and 07).

## Rules

- Never hand-edit a `.aura.json`: a test fails when it differs from what its manifest compiles to.
- The four-source budget is real. If a design needs five sounds, merge or cut one with the user.
- One Soundscape per file. Removing one means deleting both files.
