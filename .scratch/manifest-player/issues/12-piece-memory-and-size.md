# 12: A piece's memory and download size

**Status:** needs-owner-decision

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
