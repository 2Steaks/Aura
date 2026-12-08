"""Import a piece from aura-studio, AURA's studio, into AURA (ADR 0030; ADR 0027 for the player).

    npm run import-piece -- <piece>.aura.zip [--draft] [--no-render] [--no-compare] [--no-verify]

The zip is what `python -m soundscape aura export` writes in aura-studio (its ADR-032): the
manifest as signed off, its recordings (lossless, at the manifest's rate), the catalogue entries it
plays, the engine's plans and a reference render, and the `aura` block, the words and icon the owner
chose there. Nothing is asked and nothing of aura-studio is needed here: the import is one
deterministic step, and a piece it refuses goes back to the studio, never fixed here.

1. Reads `package.json` and refuses, saying why: another package format or engine decisions version,
   a status other than `approved` (or `review` with `--draft`), a draft package without `--draft`, a
   licence AURA can't ship, a lossy preview (unless `--draft`), a recording whose file doesn't match
   its hash, and for a Soundscape, words AURA's rules don't allow (category, title length and
   uniqueness, `CLAIM_WORDS`, an icon it doesn't have, labels on layers that aren't continuous).
2. Encodes each recording's playable region in 30 s chunks (with half a second of overlap each
   side) to 160 kbps MP3 in `public/pieces/<id>/<asset>-<n>-<hash8>.mp3` (gitignored: uploaded on
   deploy, ticket 11). Over 15 MB in all is refused (a Nature source: 30 MB, ADR 0029).
3. Writes `src/engine/manifest/pieces/<id>/` (manifest, catalogue with `frames`, `files.json` with
   the package's loudness calibration) and the package's plans into `src/engine/manifest/fixtures/`
   (`<id>-<seed>[-cycle].plan.json`, `<id>.manifest.json`, `<id>.catalogue.json`, `plans.json`), so
   the conformance tests hold AURA's port to the studio's engine for exactly this revision.
4. A Nature source (`aura.kind: nature-source`, id `nature-<source>`) stops here: the Nature grid
   plays it by name. A Soundscape gets `soundscapes/<id>/recipe.json` from the `aura` block (keeping
   the levels a previous import or the owner set) and `npm run soundscape` (compile, render, level).
5. Unpacks the reference render into `renders/reference/<id>/` and runs `npm run compare-piece`
   (per layer within 0.5 LU and 1 dB of the studio's render), then `npm run verify`.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]
PIECES_DATA = ROOT / "src" / "engine" / "manifest" / "pieces"
PIECES_AUDIO = ROOT / "public" / "pieces"
SOUNDSCAPES = ROOT / "soundscapes"
FIXTURES = ROOT / "src" / "engine" / "manifest" / "fixtures"
REFERENCE = ROOT / "renders" / "reference"
# The one package contract (architecture review, candidate 4): the importer, the TypeScript
# loader, the uploader and the tests read this file, so the layout and limits cannot drift.
CONTRACT = json.loads((ROOT / "src" / "engine" / "manifest" / "package-contract.json").read_text())
FORMAT = CONTRACT["format"]
BUDGET_BYTES = CONTRACT["pieceBudgetBytes"]
# A Nature source is downloaded chunk by chunk as it plays, never precached (ADR 0029).
NATURE_BUDGET_BYTES = CONTRACT["natureBudgetBytes"]
NATURE_SOURCES = tuple(CONTRACT["natureSources"])
BITRATE = CONTRACT["bitrate"]
# LAME's encoder delay plus the MP3 decoder's (576 + 529 frames, at the encoding rate). A decoder
# that ignores the LAME header's gapless info (Chrome's) starts this late; the player detects that
# from the decoded length and skips it (files.json `encoder_delay_frames`).
ENCODER_DELAY_FRAMES = CONTRACT["encoderDelayFrames"]
# Each recording is encoded in chunks the player decodes one segment at a time, so it never holds a
# piece decoded whole (manifest-player ticket 12). A chunk's core is CHUNK_S long; it carries
# CHUNK_MARGIN_S of the audio on either side, so the player can join cores away from the edges an
# MP3 encoder and a resampler blur.
CHUNK_S = CONTRACT["chunkSeconds"]
CHUNK_MARGIN_S = CONTRACT["chunkMarginSeconds"]


def CHUNK_FRAMES(sample_rate: int) -> int:  # noqa: N802
    return CHUNK_S * sample_rate
CATEGORIES = tuple(CONTRACT["categories"])
MAX_TITLE = CONTRACT["maxTitleLength"]
MAX_DESCRIPTION = CONTRACT["maxDescriptionLength"]
SLUG = re.compile(CONTRACT["slugPattern"])
SHIPPABLE_LICENCES = set(CONTRACT["shippableLicences"])


class Refused(Exception):
    pass


def ts_strings(path: Path, const: str) -> list[str]:
    """The string literals of `export const <const> = [...]` in a TypeScript file."""
    m = re.search(rf"export const {const}\b[^=]*=\s*\[(.*?)\]", path.read_text(), re.S)
    return re.findall(r"'([^']*)'", m.group(1)) if m else []


def icon_names() -> list[str]:
    text = (ROOT / "src" / "app" / "components" / "soundscape-icons.ts").read_text()
    m = re.search(r"SOUNDSCAPE_ICONS[^=]*=\s*\{(.*?)\n\};", text, re.S)
    return re.findall(r"^\s{2}'?([a-z0-9-]+)'?:", m.group(1), re.M) if m else []


def encode(audio, sample_rate: int) -> bytes:
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sample_rate), "-ac", "2", "-i", "-",
                        "-codec:a", "libmp3lame", "-b:a", BITRATE, "-f", "mp3", "-"],
                       input=audio.astype("<f4").tobytes(), capture_output=True, check=True)
    return p.stdout


def decoded_rms(folder: Path, chunks: list[dict], delay: int = 0) -> float:
    """RMS over the cores of a recording's chunks as an MP3 decoder gives them (both channels).

    A decoder that leaves the encoder delay in the output shifts every core by it, so the
    player skips it (`assemble`); this measures the same samples. Skipping it here is what
    keeps a sequential take's one gain level with the studio's lossless render.
    """
    total, count = 0.0, 0
    for ch in chunks:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(folder / Path(ch["url"]).name), "-f", "f32le",
                              "-ac", "2", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(np.float64)
        expected = ch["end_frame"] - ch["start_frame"]
        skip = delay if delay > 0 and len(x) >= expected + delay - 1 else 0
        lo = ch["core_start_frame"] - ch["start_frame"] + skip
        core = x[lo: lo + ch["core_end_frame"] - ch["core_start_frame"]]
        total += float(np.sum(core ** 2))
        count += core.size
    return float(np.sqrt(total / max(1, count)))


def engine_version() -> int:
    return CONTRACT["engineDecisionsVersion"]


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("package", type=Path, help="<piece>.aura.zip from aura-studio's `aura export`")
    ap.add_argument("--draft", action="store_true", help="a piece in review, on previews or over budget (dev only, never ships)")
    ap.add_argument("--no-render", action="store_true", help="don't run npm run soundscape")
    ap.add_argument("--no-compare", action="store_true", help="don't run npm run compare-piece")
    ap.add_argument("--no-verify", action="store_true", help="don't run npm run verify")
    args = ap.parse_args(argv)
    try:
        return run(args)
    except Refused as e:
        print(f"\n✗ refused: {e}", file=sys.stderr)
        return 1


def check_words(aura: dict, m: dict, pid: str) -> list[str]:
    """AURA's rules for the words and icon the owner chose in the studio."""
    problems = []
    claims = ts_strings(ROOT / "src" / "app" / "copy.ts", "CLAIM_WORDS")
    sid = aura.get("soundscape", pid)
    if not SLUG.match(sid):
        problems.append(f"aura.soundscape {sid!r} is not a slug")
    if aura.get("category") not in CATEGORIES:
        problems.append(f"aura.category: one of {', '.join(CATEGORIES)}")
    titles = {json.loads(p.read_text()).get("title") for p in SOUNDSCAPES.glob("*/recipe.json") if p.parent.name != sid}
    title, description = aura.get("title", ""), aura.get("description", "")
    if not 0 < len(title) <= MAX_TITLE:
        problems.append(f"aura.title: at most {MAX_TITLE} characters")
    if title in titles:
        problems.append(f"aura.title: another Soundscape is called {title!r}")
    if not 0 < len(description) <= MAX_DESCRIPTION:
        problems.append(f"aura.description: at most {MAX_DESCRIPTION} characters")
    continuous = {layer["id"] for layer in m["layers"] if layer["behaviour"] == "continuous"}
    for where, text in [("title", title), ("description", description), *[(f"labels.{k}", v) for k, v in aura.get("labels", {}).items()]]:
        if hit := next((w for w in claims if w in text.lower()), None):
            problems.append(f"aura.{where} says '{hit}': describe the sound, never what it does")
    for lid, label in aura.get("labels", {}).items():
        if lid not in continuous:
            problems.append(f"aura.labels: {lid} is not a continuous layer")
        if not 0 < len(label) <= MAX_TITLE:
            problems.append(f"aura.labels.{lid}: at most {MAX_TITLE} characters")
    if aura.get("icon") not in icon_names():
        problems.append(f"aura.icon: one of {', '.join(icon_names())} (a new icon is drawn in AURA first: ticket 06)")
    return problems


def run(args) -> int:
    try:
        z = zipfile.ZipFile(args.package)
        pkg = json.loads(z.read("package.json"))
    except (OSError, KeyError, zipfile.BadZipFile, json.JSONDecodeError) as err:
        raise Refused(f"{args.package}: not a aura-studio package ({err})")
    if pkg.get("format") != FORMAT:
        raise Refused(f"package format {pkg.get('format')!r}; this import reads {FORMAT}")
    m = json.loads(z.read("manifest.json"))
    cat = json.loads(z.read("catalogue.json"))
    pid, aura, sr = pkg["piece"], pkg["aura"], pkg["sample_rate"]
    nature = aura.get("kind") == "nature-source"
    print(f"importing {pid} rev {pkg['revision']} ({pkg['status']}) from {args.package.name}, studio {pkg['skills_commit'][:12]}")

    # 1. whether AURA can take it
    problems = []
    if pkg["engine_decisions_version"] != engine_version():
        problems.append(f"engine decisions version {pkg['engine_decisions_version']}; AURA's port follows {engine_version()}")
    if pkg["status"] != "approved" and not (args.draft and pkg["status"] == "review"):
        problems.append(f"status is {pkg['status']}: only approved pieces are imported (--draft takes review)")
    if pkg["draft"] and not args.draft:
        problems.append("a draft package (exported with --draft): import it with --draft, for development only")
    used = {a["id"]: a for a in cat["assets"]}
    for a in used.values():
        if not args.draft and "lossy-preview" in a.get("quality", {}).get("issues", []):
            problems.append(f"{a['id']} is a lossy preview (the studio swaps in the original, or --draft)")
        if a["licence"]["type"] not in SHIPPABLE_LICENCES:
            problems.append(f"{a['id']} is licensed {a['licence']['type']}, which AURA can't ship")
    if nature:
        if pid != f"nature-{aura['source']}" or aura["source"] not in NATURE_SOURCES:
            problems.append(f"a Nature source must be one of nature-{{{','.join(NATURE_SOURCES)}}}, not {pid}")
    else:
        problems += check_words(aura, m, pid)
    if problems:
        raise Refused("\n  " + "\n  ".join(problems))

    # 2. the recordings: verified, trimmed to their region, encoded
    out_audio = PIECES_AUDIO / pid
    out_audio.mkdir(parents=True, exist_ok=True)
    files, recordings, total = [], [], 0
    for rec in pkg["recordings"]:
        aid, raw = rec["asset"], z.read(rec["file"])
        if hashlib.sha256(raw).hexdigest() != rec["sha256"]:
            raise Refused(f"{aid}: {rec['file']} doesn't match its hash in package.json")
        audio, rate = sf.read(io.BytesIO(raw), dtype="float32", always_2d=True)
        if rate != sr or len(audio) != rec["frames"]:
            raise Refused(f"{aid}: {rate} Hz, {len(audio)} frames; the package says {sr} Hz, {rec['frames']}")
        if audio.shape[1] == 1:
            audio = np.repeat(audio, 2, axis=1)
        start, end = rec["region"]["start_frame"], rec["region"]["end_frame"]
        chunks = []
        for core_start in range(start, end, CHUNK_FRAMES(sr)):
            core_end = min(end, core_start + CHUNK_FRAMES(sr))
            margin = int(CHUNK_MARGIN_S * sr)
            lo, hi = max(0, core_start - margin), min(len(audio), core_end + margin)
            mp3 = encode(audio[lo:hi], sr)
            digest = hashlib.sha256(mp3).hexdigest()
            name = f"{aid}-{len(chunks):03d}-{digest[:8]}.mp3"
            (out_audio / name).write_bytes(mp3)
            chunks.append({"url": f"pieces/{pid}/{name}", "start_frame": lo, "end_frame": hi,
                           "core_start_frame": core_start, "core_end_frame": core_end,
                           "bytes": len(mp3), "sha256": digest})
            files.append({"url": f"pieces/{pid}/{name}", "bytes": len(mp3), "sha256": digest})
            total += len(mp3)
        recording = {"asset": aid, "start_frame": start, "end_frame": end,
                     "encoder_delay_frames": ENCODER_DELAY_FRAMES, "chunks": chunks}
        if rec["sequential"]:
            # A sequential take plays at one gain for the whole take, and the player never holds it
            # whole: its RMS comes from here. Measured on the decoded MP3 cores, the audio that plays,
            # as the engine measures the take it plays (`_take_rms`): LAME leaves noise-like material
            # about 0.4 dB quieter, so the original's RMS would play the take that much too quiet.
            recording["take_rms"] = decoded_rms(out_audio, chunks, recording["encoder_delay_frames"])
        recordings.append(recording)
        size = sum(ch["bytes"] for ch in chunks)
        print(f"  {aid}: {(end - start) / sr:.1f} s → {len(chunks)} chunks ({size / 1e6:.1f} MB)")
    keep = {Path(f["url"]).name for f in files}
    for stale in out_audio.glob("*.mp3"):
        if stale.name not in keep:
            stale.unlink()
    budget = NATURE_BUDGET_BYTES if nature else BUDGET_BYTES
    if total > budget and args.draft:
        print(f"  note: {total / 1024 / 1024:.1f} MB, over the {budget // 1024 // 1024} MB budget: "
              "fine for a draft (never ships), not for the real import (ticket 12)")
    elif total > budget:
        raise Refused(f"{total / 1024 / 1024:.1f} MB of recordings, over the {budget // 1024 // 1024} MB budget "
                      "(manifest-player ticket 12); the studio has to make it smaller")

    # 3. the piece's data, and its plans as conformance fixtures
    out_data = PIECES_DATA / pid
    out_data.mkdir(parents=True, exist_ok=True)
    catalogue = {"$comment": "Written by tools/manifest-player/import-piece.py from a aura-studio package. Do not edit.",
                 "sample_rate": sr, "assets": cat["assets"]}
    write(out_data / "manifest.json", m)
    write(out_data / "catalogue.json", catalogue)
    write(out_data / "files.json", {
        "$comment": "Written by tools/manifest-player/import-piece.py. The MP3s are gitignored and uploaded on deploy.",
        "piece": pid, "draft": args.draft, "bytes": total,
        # the studio's loudness calibration: the level the piece was signed off at
        "calibration_db": pkg["calibration_db"],
        "recordings": recordings,
        # every file, flat: what the build precaches and `npm run upload-pieces` copies
        "files": files,
        "credits": pkg["credits"],
    })
    print(f"  wrote src/engine/manifest/pieces/{pid}/ ({total / 1024 / 1024:.1f} MB of recordings)")
    write_fixtures(z, pkg, m, catalogue)

    # 4. the Soundscape that plays it (a Nature source has none: the grid plays it by name)
    if nature:
        print(f"  a Nature source: the grid's {aura['source']} plays it (ADR 0029); no recipe")
    else:
        sid = aura.get("soundscape", pid)
        recipe_path = SOUNDSCAPES / sid / "recipe.json"
        recipe = json.loads(recipe_path.read_text()) if recipe_path.exists() else {}
        recipe.update({"id": sid, "category": aura["category"], "title": aura["title"], "icon": aura["icon"],
                       "description": aura["description"], "gainDb": recipe.get("gainDb", 0),
                       "bed": {"from": aura.get("bed") or ("silent" if pkg["composed"] else "flagship")},
                       "piece": {"id": pid, "gainDb": recipe.get("piece", {}).get("gainDb", 0),
                                 "labels": aura.get("labels") or default_labels(m)}})
        if aura.get("icon_brief"):
            recipe["iconBrief"] = aura["icon_brief"]
        recipe_path.parent.mkdir(parents=True, exist_ok=True)
        write(recipe_path, recipe)
        print(f"  wrote soundscapes/{sid}/recipe.json")
        if not args.no_render and subprocess.run(["npm", "run", "soundscape", "--", f"soundscapes/{sid}"], cwd=ROOT).returncode:
            return 1

    # 5. held to the studio's render, then verified
    ref = REFERENCE / pid
    shutil.rmtree(ref, ignore_errors=True)
    ref.mkdir(parents=True)
    for key, name in pkg["reference"]["files"].items():
        (ref / f"{key}.flac").write_bytes(z.read(name))
    (ref / "reference.json").write_text(json.dumps({k: v for k, v in pkg["reference"].items() if k != "files"}
                                                   | {"layers": [k for k in pkg["reference"]["files"] if k != "whole"]}, indent=2) + "\n")
    if not args.no_compare and subprocess.run(["npm", "run", "compare-piece", "--", pid], cwd=ROOT).returncode:
        return 1
    if not args.no_verify:
        return subprocess.run(["npm", "run", "verify"], cwd=ROOT).returncode
    return 0


def write_fixtures(z: zipfile.ZipFile, pkg: dict, m: dict, catalogue: dict) -> None:
    """The package's plans as the conformance tests' fixtures, named after the piece."""
    pid = pkg["piece"]
    index_path = FIXTURES / "plans.json"
    index = json.loads(index_path.read_text())
    if index["engine_decisions_version"] != pkg["engine_decisions_version"]:
        raise Refused(f"the fixtures follow engine decisions version {index['engine_decisions_version']}, the package "
                      f"{pkg['engine_decisions_version']}: regenerate them (tools/manifest-player/fixtures.sh) first")
    for old in FIXTURES.glob(f"{pid}-*.plan.json"):
        old.unlink()
    names = []
    for p in pkg["plans"]:
        name = Path(p["file"]).name
        write(FIXTURES / name, json.loads(z.read(p["file"])))
        names.append(name)
    write(FIXTURES / f"{pid}.manifest.json", m)
    write(FIXTURES / f"{pid}.catalogue.json", catalogue)
    index["plans"] = sorted([n for n in index["plans"] if not n.startswith(f"{pid}-")] + names)
    index.setdefault("packages", {})[pid] = {"revision": pkg["revision"], "aura_studio_commit": pkg["skills_commit"]}
    write(index_path, index)
    print(f"  wrote {len(names)} plan fixtures (src/engine/manifest/fixtures/{pid}-*.plan.json)")


def default_labels(m: dict) -> dict[str, str]:
    """Each continuous layer's slider label when the studio named none: the manifest's name without
    its production note ("Canopy wind (recorded)" → "Canopy wind"), at most 32 characters."""
    out = {}
    for layer in m["layers"]:
        if layer["behaviour"] != "continuous":
            continue
        name = re.sub(r"\s*\([^)]*\)\s*$", "", layer.get("name", "")).strip() or layer["id"]
        if len(name) > MAX_TITLE:   # its first clause, else whole words that fit
            name = name.split(",")[0].strip() if 0 < len(name.split(",")[0]) <= MAX_TITLE \
                else name[:MAX_TITLE].rsplit(" ", 1)[0]
        out[layer["id"]] = name
    return out


def write(path: Path, value) -> None:
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")
    subprocess.run(["npx", "prettier", "--write", "--log-level=warn", str(path)], cwd=ROOT, check=False)


if __name__ == "__main__":
    sys.exit(main())
