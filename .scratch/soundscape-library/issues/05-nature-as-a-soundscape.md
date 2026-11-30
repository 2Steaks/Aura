# 05: Nature becomes a Soundscape

**Status:** resolved (2026-11-30)

**Blocked by:** 01, 02

ADR 0023: the overlay is retired; Nature is its own Soundscape with only the blender.

- [ ] A Nature Preset with no music Layers and `controls: [{ kind: 'nature' }]`. Decide which categories list it (recommend Sleep and Relax, with each Mode's `natureTrimDb`).
- [ ] Remove the global overlay toggle and `setNature` as an always-on facade path; the blend comes from the Soundscape's remembered setting.
- [ ] Migrate a saved `NatureSetting` into the Nature Soundscape's memory (settings migration test).
- [ ] Update ADR 0021's status line to "amended by 0023", the glossary entry for Nature blender, and the user guide.
