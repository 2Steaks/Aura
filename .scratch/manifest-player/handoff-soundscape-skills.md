# Handoff: soundscape-skills changes for AURA

For an agent working in `/Users/bensimpson/Sites/soundscape-skills`. Read that repo's `INTEGRATION.md` and `documentation/architecture.md` first, then this. Propose before changing anything that alters rendered audio.

## Why

AURA (`/Users/bensimpson/Sites/aura`, a local-first PWA) will play this repo's approved pieces itself: it ships the manifest, a catalogue subset and the audio, and a TypeScript port of this engine's decisions performs them in Web Audio, each layer under independent control. Decision: AURA's `docs/adr/0027-soundscape-skills-pieces-played-by-a-port-of-their-engine.md`. AURA's tickets: `.scratch/manifest-player/` in that repo.

The port must make **exactly** the decisions this engine makes, so the two repos share a contract: the manifest schema, plus a **plan** this repo exports. AURA's tests compare its port with the plan, decision for decision.

## H1: `python -m soundscape plan` (AURA is blocked on this)

```
python -m soundscape plan <manifest.json> --from 0 --to 3600 [--seed N] [--sample-rate 48000] -o plan.json
```

Values in the example are illustrative. Every decision the engine makes for `[from, to)`, from the same code paths the renderer uses (refactor so the renderer and `plan` share them; no second implementation). No audio is rendered except where a value needs it (`rms_gain`). Output:

```json
{
  "format": "soundscape-plan/1",
  "engine_decisions_version": 1,
  "manifest_id": "rainfall", "revision": 7, "seed": 42, "sample_rate": 48000,
  "window": { "from_s": 0, "to_s": 3600 },
  "constants": { "segment_s": 60, "segment_xfade_s": 10, "ref_rms": 0.1 },
  "assets": { "fs-849219": { "frames": 9262536, "segments": [{ "start_s": 0, "end_s": 192.9 }] } },
  "layers": {
    "bed-rain-tent": {
      "behaviour": "continuous",
      "placement": { "azimuth_deg": 0, "elevation_deg": 0 },
      "gain_automation": { "base": -14, "segments": [[0, 60, -14, -12, "s-curve"]] },
      "drift": { "depth_db": 1.5, "period_s": 97.3, "points": [{ "k": 0, "value": -0.41 }] },
      "segments": [
        { "index": 0, "start_s": 0,
          "components": [{ "k": 0, "asset": "fs-554674", "region": { "start_s": 0, "end_s": 216 },
                           "order": "random", "offset_frames": 123456,
                           "contiguous_in": false, "contiguous_out": false, "rms_gain": 0.73 }] }
      ]
    }
  }
}
```

- `frames`: the asset's length at `sample_rate` after the engine's own resampling (`resample_poly`), which is what offsets are drawn against.
- `order`: `random`, `sequential` or `loop` (the short-take case).
- Endless pieces: cover every cycle the window touches, times absolute.
- Intermittent layers (later; emit them now if cheap): every event's `Event` fields plus its phrase (`asset`, `start_s`, `end_s`).
- `engine_decisions_version`: a constant in the engine. **Bump it in any change that alters a decision** (a draw added, reordered or removed; a constant changed). AURA's conformance test then fails until its port follows, which is intended.
- **Run `plan` on arm64** (Apple Silicon, as the renders are). numpy there fuses `uniform`'s `low + range * x` into one rounding; x86-64 builds don't, so a last-bit difference would break AURA's exact test. If CI runs on x86-64, generate fixtures locally.
- Tests: `plan` agrees with what `render_window` actually used (instrument it in a test), and is deterministic.

## H2: originals in the catalogue

The catalogue still points at lossy Freesound previews (`quality.issues: lossy-preview`). Swap in the originals for the approved pieces.

- Rainfall's two originals are already downloaded (2026-12-04) into `assets/originals/` (gitignored by `*.wav`):
  - `fs-554674.wav`: 48 kHz float stereo, 1285.5 s, sha256 `3a1225175b2cca4948a6e9c504f82fee2baed3bf47d752d5f98680650778eb5e`. Still the `looped-upload` (a 216 s clip six times): keep only the first pass, as now.
  - `fs-849219.wav`: 96 kHz float stereo, 193.0 s, sha256 `ca360d34f8bad20477282ff57751f1aae1790231cf198d3e213752b55dad8c28`.
- Woodland Endless needs fs-277466, fs-583979, fs-577568, fs-435206, fs-489774 fetched the same way.
- Decide how the catalogue holds an original (replace the preview's `path`, `sha256`, `technical`; drop `lossy-preview`), and **re-check every `segments` region on the original** (the preview may be trimmed or offset). Re-render the piece and check its report and benchmark; a changed render goes back to `review` for the owner, never straight to `approved`.

## H3: Freesound sign-in notes

The docs say originals need an OAuth token but not how to get one now. Learned on 2026-12-04:

- Freesound requires **PKCE** (`code_challenge_method=S256`); an authorise link without it returns `invalid_request`.
- With the callback URL `https://freesound.org/home/app_permissions/permission_granted/`, the code appears on that page.
- The token exchange works as a **public client**: `client_id`, `grant_type=authorization_code`, `code`, `code_verifier`, `redirect_uri`, and **no** `client_secret` (sending the API key as the secret returns `invalid_client`). The token lasts 24 hours; a refresh token comes with it.
- The CLI reads `FREESOUND_OAUTH_TOKEN` from the environment (`__main__.py`), but `freesound.py`'s docstring still describes an `--oauth-token` flag. Fix the docstring.

Consider a small `python -m soundscape freesound login` that does the PKCE dance and prints the export line. Never write a token or key to the repo.

## H4: "playable in AURA" as a check

Add an `aura` profile to the validator (warnings, not errors): reports anything AURA's port can't play yet. First version: endless only; continuous recorded layers only; no procedural sources, intermittent layers, triggers, reverb sends, width below 1, binaural, time-varying low-pass or EQ. The `soundscape-director` skill runs it before `ready-for-sign-off` when a piece is meant for AURA, and says what isn't supported.

## Rules that stay

A person signs off every piece (agents never write `approved`). Recordings first. Determinism by absolute time. No app-side normalisation beyond AURA's one static offset (ADR 0027), which the A/B on AURA's render covers.

## Done when

H1 merged with tests, and AURA's `tools/manifest-player/fixtures.sh` can generate fixtures for Rainfall and Woodland Endless. H2 for Rainfall reviewed by the owner. H3 and H4 merged.
