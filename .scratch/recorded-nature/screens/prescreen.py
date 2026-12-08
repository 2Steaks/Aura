"""prescreen.py --tag rain "<query>" ... [--skip ids] [--min-dur 150]: search Freesound (CC0/CC BY,
--min-dur to 2400 s, >=44.1 kHz, stereo, uploaded as WAV/FLAC/AIFF, tagged --tag), and screen each one's
HQ preview (first ~150 s): PLR per 70 s slice (AURA's bar: <= 15 dB), <150 Hz share, L/R correlation,
bursts (1 s over the 30 s median by 6 dB). --min-dur 60 opens up single-species song takes."""
import io, json, os, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf, pyloudnorm as pl
from scipy.signal import resample_poly
from scipy.ndimage import median_filter
key = os.environ["FREESOUND_API_KEY"]
args = sys.argv[1:]
def opt(name, default=""):
    if name in args:
        i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
pages = int(opt("--pages", "2")); sorts = opt("--sorts", "rating_desc").split(","); tag = opt("--tag", "rain"); user = opt("--user"); opt_user = f'username:"{user}" ' if user else ""; skip = set(opt("--skip").split(",")); min_dur = int(opt("--min-dur", "150"))
BAD = opt("--bad", "thunder,traffic,car ,cars,road,voice,talk,people,plane,engine,dog,city,street,umbrella,window,roof,gutter,indoor,inside,tent,bird,insect,cricket,cicada,frog,porch,balcony,metal,tin,town,hail").split(",")
import time, urllib.error
def get(u, raw=False):
    h = {"Authorization": "Token " + key}
    if raw: h["Range"] = "bytes=0-2500000"
    for attempt in range(8):
        try:
            r = urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=90)
            return r.read() if raw else json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429: raise
            time.sleep(20 + 10 * attempt)   # Freesound: 30 requests a minute
    raise RuntimeError("throttled")
cands, seen = [], set()
for q, page, sort in [(q, p, so) for q in args for p in range(1, pages + 1) for so in sorts]:
    f = f'{opt_user}tag:{tag} duration:[{min_dur} TO 2400] samplerate:[44100 TO *] channels:2 (license:"Creative Commons 0" OR license:"Attribution")'
    try: res = get("https://freesound.org/apiv2/search/text/?" + urllib.parse.urlencode({"query": q, "filter": f, "sort": sort, "page": page, "page_size": 50,
            "fields": "id,name,license,duration,bitdepth,type,avg_rating,num_ratings,username,description,previews"}))["results"]
    except Exception as e:
        print(f"search failed: {q} p{page} {sort}: {e}", file=sys.stderr); continue
    for s in res:
        t = (s["name"] + " " + s["description"]).lower()
        if s["id"] in seen or str(s["id"]) in skip or s["type"] not in ("wav", "flac", "aiff") or any(b in t for b in BAD): continue
        seen.add(s["id"]); cands.append(s)
print(f"{len(cands)} candidates", flush=True)
def screen(s):
    try:
        x, sr = sf.read(io.BytesIO(get(s["previews"]["preview-hq-mp3"], raw=True)), dtype="float32", always_2d=True)
    except Exception as e:
        return f'     {s["id"]:>7} ERROR {e}'
    m = pl.Meter(sr); W = 70 * sr; plr = []
    for i in range(0, max(1, len(x) - W + 1), 35 * sr):
        seg = x[i:i + W]
        plr.append(20 * np.log10(np.abs(resample_poly(seg, 4, 1, axis=0)).max() + 1e-12) - m.integrated_loudness(seg))
    mono = x.mean(1); spec = np.abs(np.fft.rfft(mono[: sr * 60])) ** 2; fr = np.fft.rfftfreq(len(mono[: sr * 60]), 1 / sr)
    low = spec[fr < 150].sum() / spec.sum(); corr = np.corrcoef(x[:, 0], x[:, 1])[0, 1]
    h = sr // 2; e = 20 * np.log10(np.sqrt((mono[: len(mono) // h * h].reshape(-1, h) ** 2).mean(1)) + 1e-12)
    bursts = int((e - median_filter(e, 61, mode="nearest") > 6).sum()); plr = np.array(plr); ok = np.mean(plr <= 15)
    flag = "PASS" if ok >= 0.99 and low < 0.3 and corr > 0 and bursts <= 2 else "    "
    return f'{flag} {s["id"]:>7} {"CC0" if "zero" in s["license"] else "BY":3} {s["duration"]:5.0f}s {s["bitdepth"] or "?"}b r{s["avg_rating"]:.1f}({s["num_ratings"]}) PLR {np.median(plr):4.1f}/{plr.max():4.1f} low{low:4.0%} corr{corr:5.2f} bursts{bursts:3} {s["username"][:12]:12} {s["name"][:44]}'
with ThreadPoolExecutor(4) as pool:
    for line in pool.map(screen, cands): print(line, flush=True)
