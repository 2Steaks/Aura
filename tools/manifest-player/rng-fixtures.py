"""Write the conformance fixtures for AURA's port of numpy's generator (ADR 0027, manifest-player
ticket 01): src/engine/manifest/fixtures/rng.json, every value drawn by real numpy.

Each case is one stream, `rng_for(seed, *keys)` as soundscape-skills defines it (loaded from
../soundscape-skills when it is there, so the fixtures follow the real definition), and a list of
calls made on it in order, with their results. Calls are interleaved on purpose: PCG64 keeps the
high half of a 64-bit draw for the next 32-bit one, and only interleaving shows that state carried.
uint64 values are decimal strings (JSON numbers lose them past 2^53).

    python3 tools/manifest-player/rng-fixtures.py [--skills ../soundscape-skills]
"""
import argparse
import importlib.util
import json
import zlib
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'src' / 'engine' / 'manifest' / 'fixtures' / 'rng.json'


def load_rng_for(skills: Path):
    dist = skills / 'soundscape' / 'render' / 'dist.py'
    if not dist.exists():
        print(f'{dist} not found: using the definition copied here')
        return lambda seed, *keys: np.random.default_rng([seed] + [zlib.crc32(str(k).encode()) for k in keys])
    spec = importlib.util.spec_from_file_location('soundscape_dist', dist)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.rng_for


# (seed, keys): the shapes the engine uses, plus edges of SeedSequence's coercion.
STREAMS = [
    (42, ['bed-rain-tent', 'segment', 0, 0]),
    (42, ['bed-rain-tent', 'segment', 17, 0]),
    (42, ['bed-rain-tent', 'drift-period']),
    (42, ['bed-rain-tent', 'drift', 0]),
    (42, ['bed-rain-tent', 'drift', 123]),
    (42, ['bed-rain-tent', 'placement']),
    (20261130, ['texture-canopy-wind', 'segment', 3, 1]),
    (20261130, ['bed-forest-air', 'drift', 40]),
    (20261130, ['event-robin', 'onsets', 'cycle', 2]),
    (20261130, ['reverb']),
    (0, []),
    (0, ['x']),
    (7, ['ünïcode-layer', 'segment', 1, 0]),
    (2**32 - 1, ['a', 'b', 'c', 'd', 'e', 'f']),
    (2**32, ['large-seed']),
    (2**64 + 12345, ['two-word-seed', 9]),
]

# Calls, as (method, args). integers ranges cover numpy's paths: 32-bit Lemire, exactly 2^32 - 1
# (raw 32-bit draws), and 64-bit Lemire; the segment offsets are frames, up to ~2^26.
CALLS = [
    ('next_uint64', []),
    ('random', []),
    ('integers', [0, 10]),
    ('random', []),
    ('integers', [0, 30_000_000 + 1]),
    ('integers', [0, 2]),
    ('uniform', [-1, 1]),
    ('integers', [0, 2**32]),
    ('integers', [0, 2**32]),
    ('integers', [-5, 5]),
    ('integers', [0, 2**40 + 7]),
    ('uniform', [40, 90]),
    ('uniform', [0, 3.7]),
    ('uniform', [-0.25, 1e-3]),
    ('uniform', [60, 180]),
    ('integers', [0, 3]),
    ('choice', [[-85, -70, -55, 55, 70, 85]]),
    ('integers', [0, 1]),
    ('integers', [10, 2**31]),
    ('random', []),
    ('integers', [0, 7]),
    ('integers', [0, 7]),
    ('integers', [0, 7]),
    ('next_uint64', []),
]


def call(rng, method, args):
    if method == 'next_uint64':
        return str(int(rng.bit_generator.random_raw()))
    if method == 'random':
        return float(rng.random())
    if method == 'uniform':
        return float(rng.uniform(*args))
    if method == 'integers':
        return int(rng.integers(*args))
    if method == 'choice':
        return float(rng.choice(args[0]))
    raise ValueError(method)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--skills', type=Path, default=ROOT.parent / 'soundscape-skills')
    args = parser.parse_args()
    rng_for = load_rng_for(args.skills)
    cases = []
    for seed, keys in STREAMS:
        rng = rng_for(seed, *keys)
        cases.append({
            'seed': str(seed),
            'keys': keys,
            'calls': [{'method': m, 'args': a, 'result': call(rng, m, a)} for m, a in CALLS],
        })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        '$comment': 'Written by tools/manifest-player/rng-fixtures.py from real numpy. Do not edit.',
        'numpy': np.__version__,
        'cases': cases,
    }, indent=1, ensure_ascii=False) + '\n')
    print(f'wrote {OUT.relative_to(ROOT)}: {len(cases)} streams, numpy {np.__version__}')


if __name__ == '__main__':
    main()
