# 12: Nature: thunder from recordings

**Status:** ready-for-agent

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] soundscape-skills: curate originals (CC0 / CC BY), write `nature-thunder`, render an hour, report and repetition check, blind A/B against AURA's synthesised thunder.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the thunder synthesis.

## Comments

**2026-12-08, the owner's order: thunder, waves, night, birds, bonfire. Thunder isolated, no rain (rain is its own cell).** Plan: storm takes with the lightest rain; cut the rolls (`catalogue add --segments auto`) into an intermittent event layer, and low-pass them (distant thunder lives under about 300 Hz, rain's hiss above), over a very faint low rumble bed so the cell is never silent (the nature tests want rolls near the shared loudness over a murmur of −45 to −32 LUFS). Paused before downloading: Freesound's 500-a-day download limit (search still works). Preview screen so far in `.scratch/recorded-nature/screens/prescreen-thunder.txt`.

## Picking up

The screening tools are kept in `.scratch/recorded-nature/screens/` (`prescreen.py`: search and screen previews; `plr.py`, `screen.py`: full checks on originals; `fs_add.sh`: catalogue a Freesound original with its licence). Run them with soundscape-skills' venv and `.env`; keep a screen to one or two pages (`--pages 2`) so it stays within the daily limit.
