# 12: Nature: thunder from recordings

**Status:** ready-for-agent

**Blocked by:** 01, 03

See the spec's table for this source's bed and events.

- [ ] aura-studio: curate originals (CC0 / CC BY), write `nature-thunder`, render an hour, report and repetition check, blind A/B against AURA's synthesised thunder.
- [ ] Import as a draft (`npm run import-piece`), level to −22 LUFS soloed, named `nature-<source>` so the bus picks it up, nature tests pass on it.
- [ ] Owner signs off in the app; import as approved; delete the thunder synthesis.

## Comments

**2026-12-08, the owner's order: thunder, waves, night, birds, bonfire. Thunder isolated, no rain (rain is its own cell).** Plan: storm takes with the lightest rain; cut the rolls (`catalogue add --segments auto`) into an intermittent event layer, and low-pass them (distant thunder lives under about 300 Hz, rain's hiss above), over a very faint low rumble bed so the cell is never silent (the nature tests want rolls near the shared loudness over a murmur of −45 to −32 LUFS). Paused before downloading: Freesound's 500-a-day download limit (search still works). Preview screen so far in `.scratch/recorded-nature/screens/prescreen-thunder.txt`.

**2026-12-08, download queue ready (not run: the daily limit is still spent).** `.scratch/recorded-nature/screens/download-queue.tsv` lists the chosen originals in the owner's order, and `fetch-next.sh` downloads and catalogues each one before moving to the next, so a rerun after the reset continues where it stopped.

Thunder picks, from `prescreen-thunder.txt` (all CC0/CC BY): fs-796529 (CC0, 24-bit, 229 s, "Dry storm thunders", low 71%, 36 bursts), fs-858322 (BY, 24-bit, 312 s, "Distant Thunder Ambiance", low 96%, 51 bursts) and fs-361401 (CC0, 16-bit, 427 s, "Distant Thunder", low 97%, 37 bursts) for the rolls; fs-573669 (CC0, 16-bit, 267 s, TRP's dry distant rolling, 72 bursts) as more roll material; fs-238534 (CC0, 24-bit, 1182 s, "Rain and Thunder at night", low 99%, 29 bursts) and fs-462339 (CC0, 24-bit, 1800 s, felix.blume, "Rain and thunder during the night, in Brazil", low 72%, 25 bursts) for the faint bed. Rain is filtered off with the rolls' 300 Hz low-pass; if a take's low band is still rain, screen it out then. Alternates kept in the prescreen: fs-577316, fs-581232, fs-530416, fs-124600, fs-132979.

**2026-12-08, downloaded and catalogued.** All six chosen takes are in `../aura-studio/assets/originals/` and the studio catalogue: the four rolls (fs-796529, fs-858322, fs-361401, fs-573669) with `--segments auto`, and the two night beds (fs-238534, fs-462339) whole-file. Next: screen the low band for rain, then build `nature-thunder` in aura-studio.

## Picking up

The screening tools are kept in `.scratch/recorded-nature/screens/` (`prescreen.py`: search and screen previews; `plr.py`, `screen.py`: full checks on originals; `fs_add.sh`: catalogue a Freesound original with its licence). Run them with aura-studio's venv and `.env`; keep a screen to one or two pages (`--pages 2`) so it stays within the daily limit.
