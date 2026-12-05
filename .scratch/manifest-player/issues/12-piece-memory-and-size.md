# 12: A piece's memory and download size

**Status:** memory done (option A); the download size still needs the owner's decision

**Blocked by:** none (affects 05, 08, 09)

Measured 2026-12-04 while building ticket 04. Sizes are the trimmed recordings (only the regions the manifest uses), at 48 kHz:

| Piece | Recorded seconds | MP3 at 160 kbps | Decoded (float32 stereo) |
| --- | --- | --- | --- |
| Rainfall rev 5 | 409 (fs-554674 0–216 s, fs-849219 whole) | about 8.2 MB | about 157 MB |
| Woodland Endless rev 12 | 1588 (fs-277466 286, fs-583979 105, fs-577568 160, fs-435206 237, fs-489774 800) | about 32 MB | about 610 MB |

Two problems:

1. **Download:** Woodland Endless is twice the spec's 15 MB budget. fs-489774 (800 s of wind) is half of it.
2. **Memory:** the player keeps every recording decoded. iOS Safari is known to kill pages holding a few hundred MB of decoded audio; even Rainfall's 157 MB is a lot on a phone.

Options:

- **A. Decode just in time (recommended for memory).** The import splits each trimmed recording into chunks (say 30 s, cut at frame boundaries, encoded gaplessly), and the player decodes only the chunks the next two segments need and releases the rest. Holds about two segments a layer: under 40 MB for either piece. Costs a decode each minute per layer (tens of ms, off the audio thread) and a more involved import and player.
- **B. Lower the bitrate** (128 kbps: Woodland Endless about 25 MB) or **raise the budget**: fixes neither memory nor, alone, the download.
- **C. Ask soundscape-skills for a shorter wind pool** (a region of fs-489774): changes the rendered audio, so it is a proposal there and the piece goes back to review.

Memory needs A whatever is chosen for the download.

## Comments

**2026-12-05, memory: option A done.** The import encodes each recording in 30 s chunks with 0.5 s of overlap each side (`public/pieces/<id>/<asset>-<n>-<hash8>.mp3`; `files.json` gains `recordings`, each with its chunks, and keeps the flat `files` list the build and the upload read). The player asks the app for a chunk's bytes (`engine.setPieceFetch`, the app's `fetch`), decodes only what a segment needs 20 s before it starts, one chunk and one preparation at a time, builds that segment's 70 s slice (cores joined by a 5 ms crossfade inside the overlap, the encoder delay skipped when the decoder leaves it in) and lets it go when it has played. Offline, the control clock now waits for a tick's promise, so renders stay exactly what a live run prepares in time.

Measured (`npm run compare-piece`, the player's own count of decoded audio held):

| Piece | Before (whole recordings) | Now (peak) |
| --- | --- | --- |
| Rainfall rev 5 | about 157 MB | 54 MB (two 70 s slices) |
| Woodland Endless rev 12 | about 610 MB | 161 MB (two slices for each of three layers) |

Plus, briefly, at most two decoded chunks (about 12 MB each) during a preparation. Both pieces still match soundscape-skills within 0.04 LU and 0.06 dB per layer.

Found on the way: LAME at 160 kbps leaves noise-like material about 0.4 dB quieter (it drops detail under the masking threshold). Random slices are normalised on the decoded audio, so that cancels; a sequential take's one gain now comes from `take_rms` measured on the decoded MP3 cores by the import (from the original it played the Woodland bed 0.43 dB quiet).

Further, if a phone needs it: play each segment as short sub-buffers decoded just in time (about 10 s each), for roughly a third of today's peak; it needs a separate RMS pass per random slice and frame-aligned start times. Not done.

**Still open: the download.** Chunking adds about 3% (the overlaps): Rainfall 8.1 MB, Woodland Endless 31.3 MB against the 15 MB budget. Options B and C above stand.

## Comments

**2026-12-05, memory: option A done.** The import encodes each recording in 30 s chunks with 0.5 s of overlap each side (`public/pieces/<id>/<asset>-<n>-<hash8>.mp3`; `files.json` gains `recordings`, each with its chunks, and keeps the flat `files` list the build and the upload read). The player asks the app for a chunk's bytes (`engine.setPieceFetch`, the app's `fetch`), decodes only what a segment needs 20 s before it starts, one chunk and one preparation at a time, builds that segment's 70 s slice (cores joined by a 5 ms crossfade inside the overlap, the encoder delay skipped when the decoder leaves it in) and lets it go when it has played. Offline, the control clock now waits for a tick's promise, so renders stay exactly what a live run prepares in time.

Measured (`npm run compare-piece`, the player's own count of decoded audio held):

| Piece | Before (whole recordings) | Now (peak) |
| --- | --- | --- |
| Rainfall rev 5 | about 157 MB | 54 MB (two 70 s slices) |
| Woodland Endless rev 12 | about 610 MB | 161 MB (two slices for each of three layers) |

Plus, briefly, at most two decoded chunks (about 12 MB each) during a preparation. Both pieces still match soundscape-skills within 0.04 LU and 0.06 dB per layer.

Found on the way: LAME at 160 kbps leaves noise-like material about 0.4 dB quieter (it drops detail under the masking threshold). Random slices are normalised on the decoded audio, so that cancels; a sequential take's one gain now comes from `take_rms` measured on the decoded MP3 cores by the import (from the original it played the Woodland bed 0.43 dB quiet).

Further, if a phone needs it: play each segment as short sub-buffers decoded just in time (about 10 s each), for roughly a third of today's peak; it needs a separate RMS pass per random slice and frame-aligned start times. Not done.

**Still open: the download.** Chunking adds about 3% (the overlaps): Rainfall 8.1 MB, Woodland Endless 31.3 MB against the 15 MB budget. Options B and C above stand.
