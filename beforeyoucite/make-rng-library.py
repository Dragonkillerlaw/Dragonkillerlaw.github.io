"""Regenerate the small, fixed scientific reference library. Optional at build time."""
from base64 import b64encode
import json
from pathlib import Path
import random
import numpy as np

SEEDS = [0, 1, 7, 10, 42, 100, 123, 1234, 2024, 2025]
COUNT = 1024


def generate(seed):
    # Each series starts with a fresh generator, including across distributions.
    py_uniform, py_normal = random.Random(seed), random.Random(seed)
    return {
        "NumPy RandomState.randn": np.random.RandomState(seed).randn(COUNT),
        "NumPy RandomState.random_sample": np.random.RandomState(seed).random_sample(COUNT),
        "NumPy default_rng.standard_normal": np.random.default_rng(seed).standard_normal(COUNT),
        "NumPy default_rng.random": np.random.default_rng(seed).random(COUNT),
        "Python random.random": [py_uniform.random() for _ in range(COUNT)],
        "Python random.gauss": [py_normal.gauss(0, 1) for _ in range(COUNT)],
    }


if __name__ == "__main__":
    series = [generate(s) for s in SEEDS]
    names = list(series[0])
    library = dict(seeds=SEEDS, generators=names, length=COUNT, streams=[
        b64encode(np.asarray(row[name], dtype="<f8").tobytes()).decode("ascii")
        for row in series for name in names
    ])
    target = Path(__file__).with_name("rng-library.json")
    target.write_bytes((json.dumps(library, indent=2) + "\n").encode("ascii"))
