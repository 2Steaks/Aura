# 03: Colour field for Soft Noise

**Status:** resolved (2026-11-30): two continuous axes rather than grid cells; see docs/modes/deep-focus.md

**Blocked by:** 01

Replace the Colour slider with a 2D field and a draggable icon that picks which noise colours play.

- [ ] Decide the field (recommended: reuse `src/engine/nature/grid.ts`, noise colours as grid cells, four neighbours on equal-power curves, so blend rules are tested once). Write the layout into `docs/modes/deep-focus.md`.
- [ ] Engine: a noise-colour blend on the organic-noise Layer, glided, no clicks while dragging (render test with a fast drag).
- [ ] UI component shared with the Nature blender where it can be (marker, drag, keyboard nudges, screen-reader description).
- [ ] Migrate the remembered slider value to a field position.
- [ ] Listening check recorded as PENDING in `docs/development-status.md`.
