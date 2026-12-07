#!/usr/bin/env python3
"""
Run fair Whole-State PBE (8 configs: {strict-no-nth, with-nth} x {W, WR} x {a: 20/2000ms, b: 32/15000ms})
using the minimal heap-update component set (excluding head/tail/cons/nil/concat) and passthrough default.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
from pathlib import Path
import subprocess
import threading
import time

OUT_DIR = Path(__file__).resolve().parent
REPO_ROOT = OUT_DIR.parents[3]
RESULTS_PATH = OUT_DIR / "minimal_results.jsonl"

METHODS = [
    "setAt",
    "append",
    "prepend",
    "insertAfterAt",
    "popBack",
    "popFront",
    "removeAt",
    "concat",
    "swapAdjacentAt",
    "splitAfterAt",
]

WRITE_LOCK = threading.Lock()


def run_whole(comp_set: str, variant: str, budget: str, method: str) -> dict:
    env = {k: v for k, v in os.environ.items() if not k.startswith(("ESCHER_", "REFSYN_", "MOLD_"))}
    cmd = ["node", "--max-old-space-size=4096", str(OUT_DIR / "run_minimal_baseline.mjs"), comp_set, variant, budget, method]
    t0 = time.monotonic()
    try:
        proc = subprocess.run(cmd, cwd=str(REPO_ROOT), env=env, capture_output=True, text=True, timeout=300)
    except subprocess.TimeoutExpired:
        return {
            "side": f"{comp_set}:{variant}",
            "compSet": comp_set,
            "variant": variant,
            "budget": budget,
            "method": method,
            "success": False,
            "ms": round((time.monotonic() - t0) * 1000, 1),
            "error": "process timeout (300s)",
            "rows": [],
        }
    wall = round((time.monotonic() - t0) * 1000, 1)
    if proc.returncode != 0:
        return {
            "side": f"{comp_set}:{variant}",
            "compSet": comp_set,
            "variant": variant,
            "budget": budget,
            "method": method,
            "success": False,
            "ms": wall,
            "error": proc.stderr.strip()[-500:],
            "rows": [],
        }
    data = json.loads(proc.stdout.strip())
    return {
        "side": f"{comp_set}:{variant}",
        "compSet": comp_set,
        "variant": variant,
        "budget": budget,
        "method": method,
        "componentMode": "minimal-heap",
        "success": data["success"],
        "ms": round(data["ms"], 1),
        "wall_ms": wall,
        "rows": data["rows"],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=6)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if args.force and RESULTS_PATH.exists():
        RESULTS_PATH.unlink()

    existing = []
    if RESULTS_PATH.exists():
        with RESULTS_PATH.open(encoding="utf-8") as f:
            for line in f:
                if line.strip():
                    existing.append(json.loads(line))
    seen = {(r["side"], r["budget"], r["method"]) for r in existing}

    tasks = []
    for comp in ("strict-no-nth", "with-nth"):
        for var in ("W", "WR"):
            for b in ("a", "b"):
                for m in METHODS:
                    key = (f"{comp}:{var}", b, m)
                    if key not in seen:
                        tasks.append((comp, var, b, m))

    print(f"Pending tasks: {len(tasks)}", flush=True)
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {ex.submit(run_whole, *t): t for t in tasks}
        done = 0
        for fut in as_completed(futs):
            done += 1
            rec = fut.result()
            with WRITE_LOCK:
                with RESULTS_PATH.open("a", encoding="utf-8") as wf:
                    wf.write(json.dumps(rec, ensure_ascii=False) + "\n")
            print(
                f"[{done}/{len(tasks)}] {rec['side']:17} b={rec['budget']} {rec['method']:15} -> {'OK' if rec['success'] else 'NG'} ({rec['ms']}ms)",
                flush=True,
            )


if __name__ == "__main__":
    main()
