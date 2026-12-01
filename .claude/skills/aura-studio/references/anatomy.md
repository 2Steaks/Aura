# What a Soundscape is in AURA

A Soundscape is a Preset (`ModePreset`) in a Mode. The home screen calls the Modes **categories**:
`adhd` (ADHD), `sleep` (Sleep), `focus` (the `deep-focus` Mode, shown as Focus), `relax` (Relax). A
recipe compiles to one Preset with five possible parts, all summed before the master bus:

| Part | What it is | Made by |
|---|---|---|
| **Bed** | The engine's generative Layers: `atmospheric-foundation`, `deep-drone`, `harmonic-pad`, `organic-noise`, `environmental-texture` (texture events `glint`, `grain`, `resonance`) | Data only: the category's flagship, or silence |
| **Pulse** | The beat Layer: a Style (pattern + tempo range), a kit of recorded hits, a level | Styles in `src/engine/layers/pulse.ts`; kits from `tools/beat-samples/` (music-production) |
| **Nature scene** | Up to four of AURA's nine synthesised sources: birds, brook, rain, leaves, wind, thunder, bonfire, crickets, waves | A nature-soundscape-designer manifest, compiled |
| **Recorded lanes** | Recordings: a `sequence` lane re-orders phrases or bed clips with cross-fades; an `events` lane scatters one-shots in time, pitch, level and pan | `tools/recorded/` from music-production, found recordings or the owner's |
| **Controls** | What the listener may change: `intensity`, `texture`, `movement` (bed macros), `beat`, `colour`, `nature`; volume and the timer always | Derived, or listed |

## Limits that hold

- **Loudness**: −20 LUFS for ADHD, Focus and Relax; −22 for Sleep (±1.5 LU, tested). The tool sets
  `gainDb` (±6 dB). A mix too quiet or too peaky to level within that needs rebalancing.
- **Headroom**: true peak under −5 dBFS at defaults, the limiter idle. Peaky sources (breaking waves,
  piano attacks, close drums) must sit lower against steady ones; that is usually the fix.
- **Spectral profile**: with a flagship bed, the Mode's music profile (very little above 2 kHz: high
  under 3–5%, presence under 1.5–3%). Without one, nature's profile (high under 15%, presence under
  25%). Crickets as a bed, hiss, cymbals and bright pops spend presence fast: keep them sparse or
  lower. Sub under 15%, infrasonic under 0.5% (nature has a 30 Hz high-pass).
- **Pulse Styles and tempos**: `heartbeat` 52–72 BPM (a low double thump), `soft` 60–90 (rounded
  tones on the root, octave, fifth), `minimal` 100–124 (kick, off-beat shaker, a tick). Kits:
  `acoustic` (frame drum, cajon, shaker, claves; the default), `machine` (a soft 808), plus any added
  (`BEAT_KITS`, `src/engine/pulse/beat-bank.json`). The Pulse sits under the bed: level 0.4–0.7.
- **Nature**: at most four sources; each manifest layer is matched by `x-aura-source`, its generator,
  then its words. What has no source isn't played, and the tool says so.
- **Recorded**: 5 MB per Soundscape; MP3 160 kbps stereo or 96 kbps mono; sets are RMS-matched and
  peak-normalised by the tools; a `sequence` lane cross-fades 6 s and never repeats a clip within the
  last 3; an `events` lane at most `maxVoices` (default 3) at once.
- **Words**: title ≤ 32 characters; description ≤ 240, sound only, none of `CLAIM_WORDS`: brain,
  cognitive, concentrat-, productiv-, scien-, clinical, therap-, heal, anxiety, stress, insomnia,
  proven, boost, improve, **wave** (so not "waves" in copy: "the sea breaking"), binaural, Hz, neuro.
- **Icons**: birds, brook, rain, leaves, wind, thunder, bonfire, crickets, waves, moon, sun, dawn,
  forest, mountain, noise, pulse (`src/app/components/soundscape-icons.ts`; a new one is a path list
  there on the 24-unit grid).

## The recipe in full

| Field | Type | Notes |
|---|---|---|
| `id` | slug | The folder's name |
| `category` | `adhd` \| `sleep` \| `focus` \| `relax` | Where it lives |
| `title`, `icon`, `description` | text | See Words, Icons |
| `bed.from` | `silent` \| `flagship` | Default silent. `flagship` keeps the category's music, Scenes and music profile |
| `bed.levels` | `{ <layer>: 0–1 }` | Over the base's levels, e.g. `{ "harmonic-pad": 0 }` to keep the drone and lose the chords |
| `bed.texture` | `{ events: { glint, grain, resonance }, eventsPerMinute: { min, max } }` | Texture events of the bed |
| `pulse` | `{ style, tempoBpm, kit?, level }` | `tempoBpm` inside the Style's range |
| `nature` | file name | A manifest beside the recipe |
| `recorded[]` | `{ set, mode, level, perMinute?, pitchSemitones?, gainDb?, pan?, maxVoices? }` | `sequence` for phrases/beds, `events` for one-shots (`perMinute` required) |
| `controls` | names | Default: macros with a flagship bed, `beat` with a Pulse |
| `gainDb` | dB | Written by the tool |

A recipe without a flagship bed has no Scenes and nature's profile; with one, the Mode's.
