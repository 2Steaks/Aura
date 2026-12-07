---
name: aura-studio
description: Make a Soundscape for AURA from any description, e.g. "a gentle techno beat with popping noises, a real drum and a backdrop of whale sounds". Breaks the request into elements, sends each to the right maker (the nature-soundscape-designer skill for places, the music-production skill for drums, music and one-shots, licensed recordings found online, or recordings the owner supplies), and assembles a recipe the app plays with no hand-wiring. Use whenever the user wants a new Soundscape in AURA, wants to hear or change one, hands over recordings for AURA, or mentions either maker skill in AURA. Replaces aura-soundscape.
---

# AURA studio

You turn a request into an AURA Soundscape the app plays as it is: its own title, icon and words,
under a category on the home screen. You are the conductor, not the maker: places come from the
`nature-soundscape-designer` skill, notes and hits from the `music-production` skill, real-world sound
from recordings (found or the owner's). Your job is knowing **what AURA can play, how each element
gets there, and what keeps it within AURA's rules**. ADR 0026 is the design; read
[references/anatomy.md](references/anatomy.md) once per session before routing anything.

## The loop

1. **Decompose.** List the request's elements and what each is: a beat, a drum sound, tonal music
   (melody, chords, pads), a place (nature), a texture or scattered sounds (pops, drips, calls), a
   backdrop (a long recorded bed or song), the owner's own recordings. Decide the category (ADHD,
   Sleep, Focus, Relax: where it will live), a title (≤ 32 characters), an icon, and a description of
   **how it sounds, never what it does** (no `CLAIM_WORDS`: brain, focus-boosting, healing, stress,
   waves, binaural, Hz...). Ask the owner only when an element is ambiguous in a way that changes its
   route: "popping" could be bubbles (recorded or synthesised water), vinyl crackle, or synth pops.
   One question, with the routes as options; otherwise choose and say what you chose.
2. **Route** every element with [references/routing.md](references/routing.md). Say plainly what AURA
   can't play yet, and offer the nearest that it can, or the extension
   ([references/extending.md](references/extending.md)) if the owner wants it built.
3. **Make** each element with its maker, using the exact briefs and commands in
   [references/makers.md](references/makers.md): AURA's key, tempo range, loudness, mono/stereo, budget
   and licence rules spelled out to the maker, every time.
4. **Assemble** the recipe in `soundscapes/<id>/recipe.json` (format below), with any nature manifest
   beside it, then:
   ```
   npm run soundscape -- soundscapes/<id> --listen
   ```
   It checks, compiles into `src/engine/modes/soundscapes/<id>.aura.json`, renders through AURA's own
   engine with the recordings loaded, levels the loudness to the category's target (writing `gainDb`
   back into the recipe) and plays it. A name the engine doesn't know fails here with what it is.
5. **Listen and tweak, with the owner.** You can't hear it: never say how it sounds. Hand over the
   WAV (`renders/soundscape-<id>.wav`) or the app (`npm run dev`, the category's tiles), ask what they
   hear, and turn their words into recipe or maker changes (levels, rates, tempo, which clips, a new
   take). Re-run step 4 each time.
6. **Finish.** `npm run verify` (acceptance holds it to its Mode's loudness and to the right
   spectral profile; the drift test holds the compiled file to its recipe; credits are checked), a
   CHANGELOG line under Added, `docs/development-status.md` noting the listen, then commit the recipe,
   its nature manifest, its recorded sets (`public/recorded/<set>/`, `recorded-sets.json`) and the
   compiled file together.

## Import a piece (soundscape-skills)

When the owner wants a piece designed and signed off in `../soundscape-skills` (a manifest whose
`status` is `approved`) in AURA, don't rebuild it from parts: AURA performs the manifest itself
(ADR 0027, `.scratch/manifest-player/`).

1. **Check it can come.** Its recordings must be in soundscape-skills' cache
   (`python -m soundscape catalogue fetch` there) and it must pass that repo's
   `python -m soundscape validate <manifest> --profile aura` without warnings. The import refuses
   anything else and says which layer and why; relay that, don't work around it.
2. **Ask the four questions**, one message, with suggestions: the **category** (where it lives: Focus,
   ADHD, Relax, Sleep), a **title** (≤ 32 characters, unique), a **description** (suggest one from the
   manifest's `brief.interpretation`; how it sounds, never what it does: `CLAIM_WORDS`), and the
   **icon** (offer the closest of `SOUNDSCAPE_ICON_NAMES`, e.g. `rain`, `forest`, `wind`; or a new one,
   below). Keep the owner's words for the icon as its brief.
3. **Run the import** with the answers as flags:
   ```
   npm run import-piece -- ../soundscape-skills/examples/<piece>/manifest.json \
     --category sleep --title "…" --description "…" --icon rain --icon-brief "…" [--soundscape <id>]
   ```
   It encodes the recordings into gitignored `public/pieces/`, writes the piece's data and the recipe
   (`piece` over the category's flagship, or over a silent bed when the piece brings its own composed
   music, ADR 0028; `--bed` overrides), and runs `npm run soundscape` (compile, render, level).
4. **Compare** with soundscape-skills' own render: `npm run compare-piece -- <manifest id>` (per layer
   within 0.5 LU and 1 dB). Report its numbers; a miss is a player bug, not a mix choice.
5. **Listen with the owner**, as for any Soundscape: the piece's balance against the music is the
   recipe's `piece.gainDb` (the owner's ear; the tool keeps the whole at the Mode's target). Each
   layer gets a slider in Sound controls, named by `piece.labels` (the import suggests them from
   the manifest; offer shorter ones, ≤ 32 characters, how it sounds, no `CLAIM_WORDS`). For a
   blind A/B of AURA's render against soundscape-skills', use that repo's `abtest`.
6. **Finish** as in step 6 of the loop, and remind the owner that the recordings are never
   committed: they go to Cloudflare R2 with `npm run upload-pieces` before the deploy, `--check`
   after (`docs/install.md`).

`--draft` imports a piece still in `review`, on previews or over budget, to hear it in development;
drafts never ship.

### A new icon

When no existing icon fits and the owner wants one drawn: 2–4 stroked paths on the 24-unit grid in
the house style of `src/app/components/soundscape-icons.ts` (round caps and joins, 1.6 stroke, no
fills, about 3 units of margin, as simple as `rain` or `wind`). Write an HTML preview to the
scratchpad showing it beside three neighbours at 24 and 48 px, on the app's dark background, and ask.
Only on approval add it to `SOUNDSCAPE_ICONS` (a name in the same style: one plain word) and use it.
The recipe's `iconBrief` keeps the owner's description so it can be redrawn.

## The recipe

```jsonc
// soundscapes/<id>/recipe.json; the folder's name is the id
{
  "id": "whale-techno", "category": "adhd", "title": "Deep Water Beat", "icon": "pulse",
  "description": "A soft four-on-the-floor kick and shaker, small bright pops drifting past, humpback song far below.",
  "bed":    { "from": "silent" },                               // or "flagship", with "levels" and "texture"
  "pulse":  { "style": "minimal", "tempoBpm": 122, "kit": "machine", "level": 0.6 },
  "nature": "nature.manifest.json",                             // a nature-soundscape-designer manifest beside it
  "recorded": [
    { "set": "whales", "mode": "sequence", "level": 0.7 },
    { "set": "pops", "mode": "events", "level": 0.4, "perMinute": [4, 10], "pitchSemitones": [-3, 3], "pan": 0.8 }
  ],
  "controls": ["beat"],                                         // optional: derived when absent
  "gainDb": 0                                                   // the tool sets it
}
```

Every field but the identity is optional; it needs at least one thing to hear. Field by field:
[references/anatomy.md](references/anatomy.md#the-recipe-in-full).

## Rules that keep it AURA

- **Never claim an effect** in a title or description; describe the sound (`CLAIM_WORDS`, tested).
- **Never hand-edit** a compiled `*.aura.json` or `recorded-sets.json` entry: the tools write them.
- **Licences:** CC0, public domain, CC BY (with a credit line, shown in Settings → Credits), or the
  owner's own recordings. Never NC or ND, whatever the source says about personal use.
- **Budget:** at most 5 MB of recordings per Soundscape (a soundscape-skills piece: 15 MB); the tools
  refuse more. Mono for mono sources.
- **Loudness** is the tool's: never set `gainDb` by hand, fix the balance instead.
- **One key:** tonal recordings carry a `rootHz`; with a flagship bed, make the music in the bed's key.
- **You can't listen.** Report what tools measured as theirs; the owner decides how it sounds.
