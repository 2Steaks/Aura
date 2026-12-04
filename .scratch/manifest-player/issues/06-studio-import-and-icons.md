# 06: aura-studio import, with icons drawn to order

**Status:** resolved (no icon drawn yet: that waits for an owner who wants one)

**Blocked by:** 05

- [x] `.claude/skills/aura-studio`: an `import` route that runs ticket 05's script, asks the four questions, and passes the answers as flags.
- [x] For the icon: offer the closest existing one; if the owner wants new, draw 2–4 stroked paths on the 24-unit grid in the house style (`soundscape-icons.ts`), show it beside its neighbours at 24 and 48 px (an HTML preview in the scratchpad), and add it to `SOUNDSCAPE_ICONS` only on approval. Keep the owner's description in the recipe (`iconBrief`) so it can be redrawn.

## Comments

**2026-12-04, done.** `.claude/skills/aura-studio/SKILL.md` has an **Import a piece** route (check it can come, the four questions in one message with suggestions, `npm run import-piece` with the answers as flags, `npm run compare-piece`, listening and the piece's balance, upload on deploy) and **A new icon** (house style: 24-unit grid, 1.6 stroke, round caps and joins; an HTML preview beside neighbours at 24 and 48 px; added to `SOUNDSCAPE_ICONS` only on approval). `routing.md` routes a signed-off soundscape-skills piece to `piece`. The import takes `--icon-brief`, kept in the recipe as `iconBrief`. Existing icons that fit the first two pieces: `rain` (Rainfall), `forest` (Woodland Endless).
