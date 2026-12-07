#!/usr/bin/env python3
"""
Step 3: Run DLL Whole-State Transformation PBE baseline (strict-no-nth and with-nth,
W and WR, budgets a and b) alongside MOLD on the exact same 10 DLNode demonstrations.
"""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import os
from pathlib import Path
import re
import subprocess
import threading
import time

OUT_DIR = Path(__file__).resolve().parent
REPO_ROOT = OUT_DIR.parents[3]
REQ_DIR = OUT_DIR / "requests"
RESULTS_PATH = OUT_DIR / "results.jsonl"
BIN = REPO_ROOT / "target/debug/examples/run_payload"
PASSTHROUGH_RUNNER = Path("/tmp/refsyn-passthrough-runner.mjs")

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
    cmd = [
        "node",
        str(OUT_DIR / "run_baseline.mjs"),
        comp_set,
        variant,
        budget,
        method,
    ]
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
        "success": data["success"],
        "ms": round(data["ms"], 1),
        "wall_ms": wall,
        "rows": data["rows"],
    }


def run_mold(mode: str, budget: str, method: str) -> dict:
    env = {k: v for k, v in os.environ.items() if not k.startswith(("ESCHER_", "REFSYN_", "MOLD_"))}
    env["ESCHER_JS_MAX_OLD_SPACE_MB"] = "4096"
    env["ESCHER_JS_PROCESS_TIMEOUT_MS"] = "90000"
    if budget == "b":
        env["ESCHER_TS_MAX_COST"] = "32"
        env["ESCHER_TS_TIMEOUT_MS"] = "15000"
        env["ESCHER_TS_SEARCH_SIZE_FACTOR"] = "3"
    else:
        env["ESCHER_TS_MAX_COST"] = "20"
        env["ESCHER_TS_TIMEOUT_MS"] = "15000" if mode == "pt" else "2000"
        env["ESCHER_TS_SEARCH_SIZE_FACTOR"] = "3"
    if mode == "pt":
        env["ESCHER_JS_RUNNER"] = str(PASSTHROUGH_RUNNER)
        env["ESCHER_TS_FREE_PASSTHROUGH"] = "1"

    req_path = REQ_DIR / f"{method}.json"
    t0 = time.monotonic()
    try:
        proc = subprocess.run([str(BIN), str(req_path)], cwd=str(REPO_ROOT), env=env, capture_output=True, text=True, timeout=180)
    except subprocess.TimeoutExpired:
        return {
            "side": f"MOLD-{mode}",
            "budget": budget,
            "method": method,
            "success": False,
            "ms": round((time.monotonic() - t0) * 1000, 1),
            "error": "process timeout (180s)",
        }
    wall = round((time.monotonic() - t0) * 1000, 1)
    m = re.search(r"HTTP (\d+)[^\n]*\n(\{.*)", proc.stdout, re.S)
    if not m:
        return {
            "side": f"MOLD-{mode}",
            "budget": budget,
            "method": method,
            "success": False,
            "ms": wall,
            "error": (proc.stdout + proc.stderr)[-500:],
        }
    resp = json.loads(m[2])
    holes = resp.get("escher_results") or []
    val = resp.get("validation") or {}
    ok = int(m[1]) == 200 and len(holes) > 0 and all(h.get("success") for h in holes) and val.get("status") == "passed"
    return {
        "side": f"MOLD-{mode}",
        "budget": budget,
        "method": method,
        "success": ok,
        "http_status": int(m[1]),
        "validation_status": val.get("status"),
        "ms": wall,
        "hole_count": len(holes),
        "rec_holes": sum(1 for h in holes if isinstance(h.get("rendered"), str) and h.get("name") and f"{h['name']}(" in h["rendered"].split("=\n", 1)[-1]),
        "composed_method_code": resp.get("composed_method_code"),
        "helpers": resp.get("code") or [],
        "holes": [{"name": h.get("name"), "success": h.get("success"), "rendered": h.get("rendered"), "error": h.get("error")} for h in holes],
        "error": resp.get("error") if not ok else None,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=4)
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
                        tasks.append(("whole", comp, var, b, m))
    for mode in ("std", "pt"):
        for b in ("a", "b"):
            for m in METHODS:
                key = (f"MOLD-{mode}", b, m)
                if key not in seen:
                    tasks.append(("mold", mode, b, m))

    print(f"Pending tasks: {len(tasks)}", flush=True)
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = {}
        for t in tasks:
            if t[0] == "whole":
                _, comp, var, b, m = t
                futs[ex.submit(run_whole, comp, var, b, m)] = t
            else:
                _, mode, b, m = t
                futs[ex.submit(run_mold, mode, b, m)] = t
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
