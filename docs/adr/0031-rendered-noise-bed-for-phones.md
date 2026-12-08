---
Status: accepted
---

# A rendered noise bed for Coloured noise on phones

On phones (the engine's `reduced` quality tier), Coloured noise plays a 15-minute bed rendered by AURA's own engine at the reduced tier with its room baked in, instead of live noise synthesis and live reverb. It is fetched on demand and cached like the Nature recordings. The bed stays inside the `organic-noise` Layer, so levels, intensity, activity, personalisation and the listener's live Colour control keep working; the full tier, desktop and every failure path stay live. This amends ADR 0020's "kept as the next step if the reduced tier still breaks up on a real phone": that step is now taken for this one Soundscape, and only on phones.

## Context

Coloured noise is one Layer of endless coloured noise and nothing else. Its live graph costs 2.06 s of desktop CPU per minute at the reduced tier after commit 5150443 (2.70 full), and the phone has never been measured: the 8 Dec fix is documented as "phone check PENDING". The owner reports it still breaks up under load. Endel, the benchmark, plays pre-rendered stems with the reverb baked in and only sequences and mixes live; a browser cannot match that with live synthesis on a busy phone. ADR 0020 rejected stems then because every Mode would exist twice and the Space macro would go inert. One nearly static Soundscape is a much smaller case, and the owner has accepted the trade for it on phones.

## Decision

- **One bed, rendered by AURA.** `npm run render-bed` renders 900 s of the Coloured noise Soundscape through the real engine at the `reduced` tier, with the space stage and the room included and the master excluded (a pre-master tap; the live master still applies volume, tilt, guard and safety). It is trimmed after the start fade-in, looped with a long equal-power crossfade, encoded at 160 kbps into 30 s-core chunks and shipped like a piece.
- **Only on the reduced tier.** `QualityLimits.reduced.preRenderedNoise` selects the bed at Bloom build; the full tier stays live. If the bed is absent, still loading, failed, or the first play is offline before its first fetch, the live engine plays (never silence).
- **Inside the Layer.** The bed feeds `organic-noise`'s output, so Layer levels, intensity, activity, personalisation and the developer view keep their meaning. Its reverb/delay sends are forced to zero (the room is baked in), and a tier change crossfades live ↔ bed while playing.
- **Live Colour.** `organic-noise.brightness` and `.low` filter the bed after its baked room; the field's corners are A/B'd against the live synthesis. Intensity and volume stay live; the Scenes' slow evolution and the design's movement are baked into the 15 minutes.
- **On demand, not precached.** A new `public/beds/<preset>/` asset kind, runtime-cached by the service worker (`aura-noise-beds`), uploaded to R2 with the pieces. ~18 MB at 160 kbps; a new ~20 MB bed budget. Phones-only assets cannot be conditionally precached, so nobody downloads it at install.
- **The repeat is accepted on phones only.** The bed loops every 15 minutes. This is an explicit exception to AURA's no-audible-loop guarantee for Coloured noise on the reduced tier; every other Mode and the full tier are unchanged.
- **AURA makes no new sound.** The bed is a render cache of the existing design, generated deterministically from the same engine code and seed; design changes still happen in aura-studio / the Soundscape data, and the bed is regenerated when the design changes.

## Considered options

- **Keep live synthesis and trim further** (buffer noise, drop the reverb send): smaller, but leaves the live path and the room in place; the trigger for the bed is the phone still breaking up after the last trim.
- **The manifest/piece player as the bed host**: mature chunked fetch/decode, but it is built for pieces, does not loop natively, sits after the space stage, and would lose the Layer semantics the owner asked to keep.
- **A recorded-bus sequence lane**: a ready crossfade loop, but it decodes whole files and sits outside the Layer, losing levels, macros and activity.
- **Several beds shuffled**: pushes repetition out but doubles or triples the download and machinery; the owner chose one long bed first.
- **Safari/iOS background audio**: out of scope; a rendered bed does not change a web app's suspension when another app is foreground.

## Consequences

- Coloured noise on phones becomes much cheaper live (near a pure playback path) and should stop breaking up under load; the first play may still be live until the ~18 MB fetch lands, then the bed takes over.
- The phone-only version repeats every 15 minutes and its room, Scenes and movement are fixed; documented in known-limitations and the user guide.
- The asset pipeline gains a new kind (beds), a budget, a runtime cache route, an upload/check step and offline tests; the service worker still precaches nothing from it.
- The full-tier reference renders and all generative guarantees are unchanged.
- **Ships only if the phone still breaks up with commit 5150443+ deployed, Battery saver on and Visuals off.** If it does not, this ADR is superseded by that device result and no bed ships. The phone check and the blind A/B are pending.
