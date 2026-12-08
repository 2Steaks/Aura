"""Import an approved soundscape-skills piece into AURA (ADR 0027, manifest-player ticket 05).

    npm run import-piece -- <manifest.json> [--category relax --title "..." --description "..."
                            --icon rain] [--soundscape <id>] [--bed flagship|silent] [--draft] [--no-render]

1. Validates the manifest with soundscape-skills' own validator and its `aura` profile, and
   refuses, naming the layer and the reason: a status other than `approved`, anything outside the
   player's first version (the profile's warnings; short takes it would loop), a licence AURA
   can't ship (NC, or no licence), recordings flagged `lossy-preview` (unless `--draft`).
2. Reads each recording from soundscape-skills' local cache (`python -m soundscape catalogue
   fetch` there fills it) and checks its sha256 against the catalogue.
3. Resamples each to the manifest's rate exactly as the engine does, trims it to the stretch the
   piece can play (its usable regions, else the whole recording), and encodes it in 30 s chunks
   (with half a second of overlap each side) to 160 kbps MP3 in
   `public/pieces/<id>/<asset>-<n>-<hash8>.mp3` (gitignored: uploaded on deploy, ticket 11; the
   hash in the name lets nginx cache it for good). Over 15 MB in all is refused.
4. Writes `src/engine/manifest/pieces/<id>/`: the manifest, the catalogue entries it plays (in
   catalogue order, the order the engine resolves them in, with `frames` at the manifest's rate),
   and `files.json` (every MP3's URL, frames, bytes and sha256, the credits CC BY asks for, and
   `calibration_db`: the Python player's constant loudness gain, `stream.calibrate`).
5. Asks for what isn't given as flags (category, title, description, icon; in a terminal only),
   writes `soundscapes/<soundscape>/recipe.json` with the piece over the category's flagship (over
   a silent bed if the piece brings its own music, a composed take: ADR 0028), and runs
   `npm run soundscape` on it (compile, render, level) unless `--no-render`.

A Nature source's piece (`nature-<source>`, ADR 0029) stops after step 4: the Nature bus plays it in
its grid cell by that name, so it has no recipe. It is fetched on demand rather than precached, so
its budget is `NATURE_BUDGET_BYTES`.

`--draft` lets a piece in `review`, still on lossy previews, or over the size budget through, to
hear and measure it in AURA before sign-off: drafts play in development only, never in a
production build.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PIECES_DATA = ROOT / "src" / "engine" / "manifest" / "pieces"
PIECES_AUDIO = ROOT / "public" / "pieces"
SOUNDSCAPES = ROOT / "soundscapes"
BUDGET_BYTES = 15 * 1024 * 1024
# A Nature source is downloaded chunk by chunk as it plays, never precached (ADR 0029).
NATURE_BUDGET_BYTES = 30 * 1024 * 1024
NATURE_SOURCES = ("birds", "brook", "crickets", "leaves", "wind", "thunder", "bonfire", "rain", "waves")
BITRATE = "160k"
# LAME's encoder delay plus the MP3 decoder's (576 + 529 frames, at the encoding rate). A decoder
# that ignores the LAME header's gapless info (Chrome's) starts this late; the player detects that
# from the decoded length and skips it (files.json `encoder_delay_frames`).
ENCODER_DELAY_FRAMES = 1105
# Each recording is encoded in chunks the player decodes one segment at a time, so it never holds a
# piece decoded whole (manifest-player ticket 12). A chunk's core is CHUNK_S long; it carries
# CHUNK_MARGIN_S of the audio on either side, so the player can join cores away from the edges an
# MP3 encoder and a resampler blur.
CHUNK_S = 30
CHUNK_MARGIN_S = 0.5


def CHUNK_FRAMES(sample_rate: int) -> int:  # noqa: N802
    return CHUNK_S * sample_rate
CATEGORIES = ("focus", "adhd", "relax", "sleep")
MAX_TITLE = 32
MAX_DESCRIPTION = 240
SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SHIPPABLE_LICENCES = {"CC0", "CC-BY", "public-domain", "owned", "licensed"}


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


def validate(skills: Path, py: str, manifest_path: Path) -> list[str]:
    """Problems from soundscape-skills' validator with the aura profile (errors and aura warnings)."""
    out = subprocess.run([py, "-m", "soundscape", "validate", str(manifest_path), "--profile", "aura", "--json"],
                         cwd=skills, capture_output=True, text=True)
    try:
        report = json.loads(out.stdout)[0]
    except (json.JSONDecodeError, IndexError):
        raise Refused(f"soundscape-skills' validator failed:\n{out.stderr or out.stdout}")
    problems = []
    for issue in report["issues"]:
        if issue["level"] == "error" or issue["message"].startswith("aura:"):
            problems.append(f"{issue['path']}: {issue['message']}")
        else:
            print(f"  note: {issue['path']}: {issue['message']}")
    return problems


def encode(audio, sample_rate: int) -> bytes:
    p = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(sample_rate), "-ac", "2", "-i", "-",
                        "-codec:a", "libmp3lame", "-b:a", BITRATE, "-f", "mp3", "-"],
                       input=audio.astype("<f4").tobytes(), capture_output=True, check=True)
    return p.stdout


def decoded_rms(folder: Path, chunks: list[dict]) -> float:
    """RMS over the cores of a recording's chunks as an MP3 decoder gives them (both channels)."""
    import numpy as np
    total, count = 0.0, 0
    for ch in chunks:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(folder / Path(ch["url"]).name), "-f", "f32le",
                              "-ac", "2", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, dtype="<f4").reshape(-1, 2).astype(np.float64)
        lo = ch["core_start_frame"] - ch["start_frame"]
        core = x[lo: lo + ch["core_end_frame"] - ch["core_start_frame"]]
        total += float(np.sum(core ** 2))
        count += core.size
    return float(np.sqrt(total / max(1, count)))


def credit(asset: dict) -> str | None:
    lic = asset["licence"]
    if not lic["type"].startswith("CC-BY"):
        return None
    who = lic.get("attribution", "unknown")
    where = f", {lic['source_url']}" if lic.get("source_url") else ""
    return f"Recording {asset['id']} by {who}{where} (CC BY)."


def ask(label: str, current: str | None, check, suggestion: str | None = None) -> str:
    """A flag's value, or the answer to a prompt in a terminal; refused when neither."""
    value = current
    while True:
        if value is not None:
            problem = check(value)
            if problem is None:
                return value
            if not sys.stdin.isatty():
                raise Refused(f"--{label}: {problem}")
            print(f"  {problem}")
        elif not sys.stdin.isatty():
            raise Refused(f"--{label} is needed (no terminal to ask in)")
        hint = f" [{suggestion}]" if suggestion else ""
        value = input(f"{label}{hint}: ").strip() or suggestion


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("manifest", type=Path)
    ap.add_argument("--skills", type=Path, default=ROOT.parent / "soundscape-skills")
    ap.add_argument("--soundscape", help="the recipe's id (default: the manifest's)")
    ap.add_argument("--category", choices=CATEGORIES)
    ap.add_argument("--title")
    ap.add_argument("--description")
    ap.add_argument("--icon")
    ap.add_argument("--icon-brief", help="the owner's words for the icon, kept so it can be redrawn")
    ap.add_argument("--bed", choices=("flagship", "silent"),
                    help="the music under the piece (default: silent if it plays a composed take, ADR 0028; else flagship)")
    ap.add_argument("--draft", action="store_true", help="allow review status and lossy previews (dev only)")
    ap.add_argument("--no-render", action="store_true", help="write everything but don't run npm run soundscape")
    args = ap.parse_args(argv)
    try:
        return run(args)
    except Refused as e:
        print(f"\n✗ refused: {e}", file=sys.stderr)
        return 1


def run(args) -> int:
    skills = args.skills.resolve()
    manifest_path = args.manifest.resolve()
    py = str(skills / ".venv" / "bin" / "python")
    sys.path.insert(0, str(skills))
    from soundscape.render.assets import Catalogue  # noqa: E402
    from soundscape.render.engine import Engine  # noqa: E402
    from soundscape.render.stream import calibrate  # noqa: E402

    m = json.loads(manifest_path.read_text())
    pid = m["id"]
    print(f"importing {pid} rev {m['provenance']['revision']} ({m['status']})")

    # 1. what it is and whether AURA can play it
    problems = validate(skills, py, manifest_path)
    if m["status"] != "approved" and not (args.draft and m["status"] == "review"):
        problems.append(f"status is {m['status']}: only approved pieces are imported (--draft takes review)")
    cat = Catalogue.load(verify_files=False)
    e = Engine(m, cat)
    n = e._segment_len()
    used: dict[str, dict] = {}
    for lid, comps in e.used.items():
        for _, res in comps:
            for a in res.assets:
                used[a["id"]] = a
                if not args.draft and "lossy-preview" in a.get("quality", {}).get("issues", []):
                    problems.append(f"layer {lid}: {a['id']} is a lossy preview (swap in the original, or --draft)")
                if a["licence"]["type"] not in SHIPPABLE_LICENCES:
                    problems.append(f"layer {lid}: {a['id']} is licensed {a['licence']['type']}, which AURA can't ship")
    for lid, layer in e.layers.items():
        if layer["behaviour"] != "continuous":
            continue
        for _, res in e.used[lid]:
            for a in res.assets:
                regions = [r for r in (a.get("segments") or []) if (r["end_s"] - r["start_s"]) * e.sr >= n]
                if not regions and len(e._asset_audio(a)) < n:
                    problems.append(f"layer {lid}: {a['id']} is shorter than a segment (the player doesn't loop takes yet)")
    if problems:
        raise Refused("\n  " + "\n  ".join(problems))

    # 2–3. the recordings: verified, resampled, trimmed, encoded
    out_audio = PIECES_AUDIO / pid
    out_audio.mkdir(parents=True, exist_ok=True)
    files, recordings, credits, total = [], [], [], 0
    sequential = {a["id"] for lid, layer in e.layers.items()
                  if layer.get("continuity", {}).get("order") == "sequential"
                  for _, res in e.used[lid] for a in res.assets}
    for aid in sorted(used):
        a = used[aid]
        path = cat.base / a["path"]
        if not path.exists():
            raise Refused(f"{aid}: not in soundscape-skills' cache ({path}); run `python -m soundscape catalogue fetch` there")
        if hashlib.sha256(path.read_bytes()).hexdigest() != a["sha256"]:
            raise Refused(f"{aid}: sha256 differs from the catalogue's (the cached file changed)")
        audio = e._asset_audio(a)
        regions = [r for r in (a.get("segments") or []) if (r["end_s"] - r["start_s"]) * e.sr >= n]
        if regions:
            start = min(int(r["start_s"] * e.sr) for r in regions)
            end = min(len(audio), max(int(r["end_s"] * e.sr) for r in regions))
        else:
            start, end = 0, len(audio)
        chunks = []
        for core_start in range(start, end, CHUNK_FRAMES(e.sr)):
            core_end = min(end, core_start + CHUNK_FRAMES(e.sr))
            margin = int(CHUNK_MARGIN_S * e.sr)
            lo, hi = max(0, core_start - margin), min(len(audio), core_end + margin)
            mp3 = encode(audio[lo:hi], e.sr)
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
        if aid in sequential:
            # A sequential take plays at one gain for the whole take, and the player never holds it
            # whole: its RMS comes from here. Measured on the decoded MP3 cores, the audio that plays,
            # as the engine measures the take it plays (`_take_rms`): LAME leaves noise-like material
            # about 0.4 dB quieter, so the original's RMS would play the take that much too quiet.
            recording["take_rms"] = decoded_rms(out_audio, chunks)
        recordings.append(recording)
        if (c := credit(a)) is not None:
            credits.append(c)
        size = sum(ch["bytes"] for ch in chunks)
        print(f"  {aid}: {(end - start) / e.sr:.1f} s → {len(chunks)} chunks ({size / 1e6:.1f} MB)")
    keep = {Path(f["url"]).name for f in files}
    for stale in out_audio.glob("*.mp3"):
        if stale.name not in keep:
            stale.unlink()
    nature = pid.removeprefix("nature-") in NATURE_SOURCES and pid.startswith("nature-")
    budget = NATURE_BUDGET_BYTES if nature else BUDGET_BYTES
    if total > budget and args.draft:
        print(f"  note: {total / 1024 / 1024:.1f} MB, over the {budget // 1024 // 1024} MB budget: "
              "fine for a draft (never ships), not for the real import (ticket 12)")
    elif total > budget:
        raise Refused(f"{total / 1024 / 1024:.1f} MB of recordings, over the {budget // 1024 // 1024} MB budget "
                      "(manifest-player ticket 12); the MP3s are left in public/pieces/ to inspect")

    # 4. the piece's data
    out_data = PIECES_DATA / pid
    out_data.mkdir(parents=True, exist_ok=True)
    frames = {aid: len(e._asset_audio(a)) for aid, a in used.items()}
    write(out_data / "manifest.json", m)
    write(out_data / "catalogue.json", {
        "$comment": "Written by tools/manifest-player/import-piece.py from soundscape-skills' catalogue. Do not edit.",
        "sample_rate": e.sr,
        "assets": [dict(a, frames=frames[a["id"]]) for a in cat.assets if a["id"] in used],
    })
    write(out_data / "files.json", {
        "$comment": "Written by tools/manifest-player/import-piece.py. The MP3s are gitignored and uploaded on deploy.",
        "piece": pid, "draft": args.draft, "bytes": total,
        # the Python player's own loudness calibration: the level the piece was signed off at
        "calibration_db": round(calibrate(e), 3),
        "recordings": recordings,
        # every file, flat: what the build precaches and `npm run upload-pieces` copies
        "files": files,
        "credits": credits,
    })
    print(f"  wrote src/engine/manifest/pieces/{pid}/ ({total / 1024 / 1024:.1f} MB of recordings)")
    if nature:
        print(f"  a Nature source: the grid's {pid.removeprefix('nature-')} plays it (ADR 0029); no recipe")
        return 0

    # 5. the Soundscape that plays it
    sid = args.soundscape or pid
    if not SLUG.match(sid):
        raise Refused(f"--soundscape {sid!r} is not a slug")
    recipe_path = SOUNDSCAPES / sid / "recipe.json"
    recipe = json.loads(recipe_path.read_text()) if recipe_path.exists() else {}
    claims = ts_strings(ROOT / "src" / "app" / "copy.ts", "CLAIM_WORDS")
    icons = icon_names()
    titles = {json.loads(p.read_text()).get("title") for p in SOUNDSCAPES.glob("*/recipe.json") if p != recipe_path}

    def claim_in(text: str) -> str | None:
        hit = next((w for w in claims if w in text.lower()), None)
        return f"says '{hit}': describe the sound, never what it does" if hit else None

    category = ask("category", args.category or recipe.get("category"),
                   lambda v: None if v in CATEGORIES else f"one of {', '.join(CATEGORIES)}")
    title = ask("title", args.title or recipe.get("title"),
                lambda v: (f"at most {MAX_TITLE} characters" if not 0 < len(v) <= MAX_TITLE
                           else "another Soundscape has it" if v in titles else claim_in(v)),
                m.get("title", "")[:MAX_TITLE])
    suggestion = re.split(r"(?<=\.)\s", m.get("brief", {}).get("interpretation", ""))[0][:MAX_DESCRIPTION]
    description = ask("description", args.description or recipe.get("description"),
                      lambda v: (f"at most {MAX_DESCRIPTION} characters" if not 0 < len(v) <= MAX_DESCRIPTION
                                 else claim_in(v)), suggestion or None)
    icon = ask("icon", args.icon or recipe.get("icon"),
               lambda v: None if v in icons else f"one of {', '.join(icons)} (a new icon: ticket 06)")
    if args.icon_brief:
        recipe["iconBrief"] = args.icon_brief
    composed = sorted(a["id"] for a in used.values() if a.get("origin") == "composed")
    bed = ({"from": args.bed} if args.bed else recipe.get("bed")
           or {"from": "silent" if composed else "flagship"})
    if bed["from"] == "silent" and composed and not args.bed and "bed" not in recipe:
        print(f"  bed: silent, the piece brings its own music ({', '.join(composed)}; ADR 0028)")
    recipe.update({"id": sid, "category": category, "title": title, "icon": icon, "description": description,
                   "gainDb": recipe.get("gainDb", 0), "bed": bed,
                   "piece": {"id": pid, "gainDb": recipe.get("piece", {}).get("gainDb", 0),
                             "labels": recipe.get("piece", {}).get("labels") or default_labels(m)}})
    recipe_path.parent.mkdir(parents=True, exist_ok=True)
    write(recipe_path, recipe)
    print(f"  wrote soundscapes/{sid}/recipe.json")
    if not args.no_render:
        return subprocess.run(["npm", "run", "soundscape", "--", f"soundscapes/{sid}"], cwd=ROOT).returncode
    return 0


def default_labels(m: dict) -> dict[str, str]:
    """Each continuous layer's slider label: the manifest's name without its production note
    ("Canopy wind (recorded)" → "Canopy wind"), at most 32 characters. The owner may shorten them."""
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
