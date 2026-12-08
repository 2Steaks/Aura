---
Status: accepted
---

# Recipes are the source; no compiled Soundscape file

The app builds each designed Soundscape's Preset directly from its recipe in
`soundscapes/<id>/recipe.json` at build time. The committed `src/engine/modes/soundscapes/<id>.aura.json`
copies are gone. This amends ADR 0024's "the manifest is the design; a compiled file is what ships"
and completes the route ADR 0026 opened (a recipe is the one source) and ADR 0030 narrowed
(designing happens in aura-studio; AURA compiles recipes only).

## Context

ADR 0024 shipped a compiled file because the app needed a validated, playable record and the
nature design was a separate manifest. ADR 0026 moved the source to a recipe and had the soundscape
tool compile it. By 2026-12-08 the compiled file was the recipe plus a `$comment`: the compiler
copied a hand-maintained list of keys, so a new recipe field could be dropped silently (the recipes'
`iconBrief` already was). The tool and the app also validated at different points, so a file could
compile and then throw when the app loaded it. The committed copy and the recipe could drift, and
the compiled files had to be kept in lockstep by a test that compared the copy with the same
whitelist.

## Decision

- **The recipe is what the build reads.** `designed.ts` globs `soundscapes/*/recipe.json` at build
  time and compiles each in memory with `compileRecipe`; the committed `*.aura.json` files are
  removed.
- **No field is dropped silently.** `compileRecipe` refuses a recipe key it does not know;
  `iconBrief` is the one allowed extra, a note for the studio's icon that the app does not play. A
  recipe that names a nature manifest is refused (ADR 0029, ADR 0030).
- **One validation point.** The same `compileRecipe` and `designedProblems` run when the app loads
  the recipe and when `npm run soundscape` renders and levels it, so a recipe cannot compile for
  the tool and fail in the app.
- **The tool compiles in memory.** `npm run soundscape` renders the recipe through AURA's engine
  and writes the measured `gainDb` back to the recipe; it no longer writes a compiled file. The
  app finds the recipe by itself.
- **The dormant nature compiler goes.** The manifest-to-Nature-scene matching code
  (`compileManifest`, `matchLayer`, `natureSceneOf` and their tables) is deleted; after ADR 0030 no
  producer wrote a nature recipe, and the hand-written Nature Soundscape builds its Preset
  directly.
- **Piece discovery follows recipes.** `upload-pieces` finds the pieces a Soundscape plays from its
  recipe, not from a compiled file.

## Consequences

- A recipe edit is the app's behaviour on the next build, with no compile step to forget and no
  copy to drift.
- A malformed recipe fails at build/module load with a named problem; the catalogue tests catch it.
- `iconBrief` is deliberately not part of the played data; the studio owns it.
- The compiled-file test becomes a recipe round-trip test: every recipe field survives except
  `iconBrief`, and the id is the folder name.
- `npm run soundscape` still exists for auditioning and levelling; it is no longer how the app
  receives a Soundscape.
