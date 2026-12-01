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
- **Budget:** at most 5 MB of recordings per Soundscape; the tools refuse more. Mono for mono sources.
- **Loudness** is the tool's: never set `gainDb` by hand, fix the balance instead.
- **One key:** tonal recordings carry a `rootHz`; with a flagship bed, make the music in the bed's key.
- **You can't listen.** Report what tools measured as theirs; the owner decides how it sounds.
