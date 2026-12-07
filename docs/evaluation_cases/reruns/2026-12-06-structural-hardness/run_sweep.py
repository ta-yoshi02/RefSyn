#!/usr/bin/env python3
"""
Sweep runner for the 2026-12-06 structure-focused benchmark suite.
Runs target/debug/examples/run_payload across N=2,3,4 x {passthrough, std}
with resume support, evaluating every synthesized program with heldout_eval.mjs.
"""

import argparse
import json
import os
import re
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parents[3]
RUN_PAYLOAD_BIN = REPO_ROOT / "target" / "debug" / "examples" / "run_payload"
HELDOUT_EVAL = BASE_DIR / "heldout_eval.mjs"
MANIFEST_PATH = BASE_DIR / "manifest.json"
REQUESTS_DIR = BASE_DIR / "requests"
RESULTS_PATH = BASE_DIR / "results.jsonl"
PASSTHROUGH_RUNNER = Path("/tmp/refsyn-passthrough-runner.mjs")
PATCH_SCRIPT = REPO_ROOT / "docs/evaluation_cases/reruns/2026-12-02-base-budget/patch_passthrough.py"

SMOKE_METHODS = [
    "bt_rotateLeftRight",
    "pt_rotateLeft",
    "sll_swapValAt_ne",
    "sll_swapAdjacentAt",
    "sll_insertAfterAt_targetFirst",
    "cdll_moveNodeToFront",
    "sll_spliceAfterAt_ge2",
    "sll_reverse",
]

WRITE_LOCK = threading.Lock()
PRINT_LOCK = threading.Lock()


def ensure_passthrough_runner():
    if PASSTHROUGH_RUNNER.exists() and Path("/tmp/refsyn-passthrough-escher/dist/synthesis/ascendrec/synthesizer.js").exists():
        return
    raise RuntimeError(
        f"Passthrough runner missing ({PASSTHROUGH_RUNNER}); regenerate with {PATCH_SCRIPT}"
    )


def load_manifest():
    with MANIFEST_PATH.open("r", encoding="utf-8") as f:
        return {item["method"]: item for item in json.load(f)}


def load_existing_results():
    records = []
    if not RESULTS_PATH.exists():
        return records
    with RESULTS_PATH.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                records.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return records


def normalize_skeleton(composed_method: str | None) -> str | None:
    if not composed_method:
        return None
    text = composed_method.strip()
    first_brace = text.find("{")
    last_brace = text.rfind("}")
    if first_brace != -1 and last_brace > first_brace:
        body = text[first_brace + 1 : last_brace]
    else:
        body = text
    lines = []
    for raw_line in body.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        line = re.sub(r"this\.\w+_h(\d+)\([^)]*\)", r"HOLE(\1)", line)
        lines.append(line)
    return re.sub(r"\s+", " ", " ".join(lines)).strip()


def extract_hole_stats(escher_results: list[dict], hole_checks: list[dict]):
    holes = []
    rec_holes = 0
    for r in escher_results or []:
        name = r.get("name", "")
        success = bool(r.get("success", False))
        rendered = r.get("rendered")
        error = r.get("error")
        is_rec = False
        if rendered:
            eq_idx = rendered.find("=\n")
            if eq_idx == -1:
                eq_idx = rendered.find("\n")
            body = rendered[eq_idx + 1 :] if eq_idx != -1 else ""
            if name and re.search(rf"\b{re.escape(name)}\s*\(", body):
                is_rec = True
        if is_rec:
            rec_holes += 1
        holes.append(
            {
                "name": name,
                "success": success,
                "recursive": is_rec,
                "rendered": rendered,
                "error": error,
            }
        )
    hole_count = len(hole_checks) if hole_checks else len(holes)
    return hole_count, rec_holes, holes


def run_heldout(method: str, class_name: str, composed_method: str, helpers: list[str]):
    payload = json.dumps(
        {
            "method": method,
            "className": class_name,
            "composedMethod": composed_method,
            "helpers": helpers,
        }
    )
    try:
        proc = subprocess.run(
            ["node", str(HELDOUT_EVAL)],
            input=payload,
            text=True,
            capture_output=True,
            timeout=20,
            cwd=str(REPO_ROOT),
        )
    except subprocess.TimeoutExpired:
        return {
            "core_passed": 0,
            "core_total": 0,
            "edge_passed": 0,
            "edge_total": 0,
            "errors": ["heldout_eval timeout"],
        }
    if proc.returncode != 0:
        return {
            "core_passed": 0,
            "core_total": 0,
            "edge_passed": 0,
            "edge_total": 0,
            "errors": [f"heldout_eval exit {proc.returncode}: {proc.stderr.strip()}"],
        }
    try:
        return json.loads(proc.stdout.strip())
    except json.JSONDecodeError as e:
        return {
            "core_passed": 0,
            "core_total": 0,
            "edge_passed": 0,
            "edge_total": 0,
            "errors": [f"heldout_eval bad JSON: {e}; stdout={proc.stdout[:200]}"],
        }


def run_single(mode: str, item: dict, n: int):
    method = item["method"]
    req_path = REQUESTS_DIR / method / f"N{n}.json"
    env = os.environ.copy()
    env["ESCHER_TS_MAX_COST"] = "20"
    env["ESCHER_JS_MAX_OLD_SPACE_MB"] = "4096"
    env["ESCHER_JS_PROCESS_TIMEOUT_MS"] = "90000"
    if mode == "passthrough":
        env["ESCHER_TS_TIMEOUT_MS"] = "15000"
        env["ESCHER_JS_RUNNER"] = str(PASSTHROUGH_RUNNER)
        env["ESCHER_TS_FREE_PASSTHROUGH"] = "1"
    else:
        env["ESCHER_TS_TIMEOUT_MS"] = "12000"
        env.pop("ESCHER_JS_RUNNER", None)
        env.pop("ESCHER_TS_FREE_PASSTHROUGH", None)

    t0 = time.monotonic()
    timed_out = False
    try:
        proc = subprocess.run(
            [str(RUN_PAYLOAD_BIN), str(req_path)],
            capture_output=True,
            text=True,
            timeout=95,
            env=env,
            cwd=str(REPO_ROOT),
        )
        stdout = proc.stdout
        stderr = proc.stderr
        returncode = proc.returncode
    except subprocess.TimeoutExpired as e:
        timed_out = True
        stdout = (e.stdout or b"").decode("utf-8", errors="replace") if isinstance(e.stdout, bytes) else (e.stdout or "")
        stderr = (e.stderr or b"").decode("utf-8", errors="replace") if isinstance(e.stderr, bytes) else (e.stderr or "")
        returncode = -1
    elapsed_ms = int((time.monotonic() - t0) * 1000)

    m = re.search(r"HTTP\s+(\d+)[^\n]*\n(\{.*)", stdout, re.DOTALL)
    http_status = int(m.group(1)) if m else None
    resp = None
    parse_error = None
    if m:
        try:
            resp = json.loads(m.group(2))
        except json.JSONDecodeError as e:
            parse_error = f"JSON decode error: {e}"
    else:
        parse_error = f"Missing HTTP+JSON output (rc={returncode}): {stdout[:200]} | {stderr[:200]}"

    record = {
        "mode": mode,
        "method": method,
        "family": item["family"],
        "class_name": item["class_name"],
        "method_name": item["method_name"],
        "params": item["params"],
        "query_class": item["query_class"],
        "expected_kind": item.get("expected_kind"),
        "op_count": item["op_count"],
        "n": n,
        "elapsed_ms": elapsed_ms,
        "timed_out": timed_out,
        "http_status": http_status,
        "validation_status": None,
        "verdict": None,
        "template_skeleton": None,
        "hole_count": 0,
        "rec_holes": 0,
        "holes": [],
        "core_passed": 0,
        "core_total": 0,
        "edge_passed": 0,
        "edge_total": 0,
        "heldout_errors": [],
        "composed_method_code": None,
        "helpers": [],
        "error": parse_error,
    }

    if resp is None:
        record["verdict"] = "SYNTH_FAIL" if timed_out else "CORE_REJECT"
        return record

    validation = resp.get("validation") or {}
    val_status = validation.get("status")
    val_error = validation.get("error")
    composed_method = resp.get("composed_method_code")
    helpers = resp.get("code") or []
    escher_results = resp.get("escher_results") or []
    hole_checks = resp.get("hole_checks") or []

    hole_count, rec_holes, holes = extract_hole_stats(escher_results, hole_checks)
    record["validation_status"] = val_status
    record["template_skeleton"] = normalize_skeleton(composed_method)
    record["hole_count"] = hole_count
    record["rec_holes"] = rec_holes
    record["holes"] = holes
    record["composed_method_code"] = composed_method
    record["helpers"] = helpers

    escher_failed = any(not h["success"] for h in holes)
    if http_status == 200 and composed_method and not escher_failed and val_status == "passed":
        held = run_heldout(method, item["class_name"], composed_method, helpers)
        record["core_passed"] = held.get("core_passed", 0)
        record["core_total"] = held.get("core_total", 0)
        record["edge_passed"] = held.get("edge_passed", 0)
        record["edge_total"] = held.get("edge_total", 0)
        record["heldout_errors"] = held.get("errors", [])
        if record["core_total"] > 0 and record["core_passed"] == record["core_total"]:
            if record["edge_passed"] == record["edge_total"]:
                record["verdict"] = "GENERAL"
            else:
                record["verdict"] = "GENERAL_PRECOND"
        else:
            record["verdict"] = "OVERFIT"
    elif escher_failed or (hole_count > 0 and composed_method is None):
        record["verdict"] = "SYNTH_FAIL"
        errs = [f"{h['name']}: {h['error']}" for h in holes if not h["success"] and h.get("error")]
        if val_error:
            errs.append(f"validation: {val_error}")
        record["error"] = "; ".join(errs) if errs else "escher synthesis failed"
    elif composed_method and val_status == "failed":
        record["verdict"] = "SYNTH_FAIL"
        record["error"] = val_error or "validation failed"
    else:
        record["verdict"] = "CORE_REJECT"
        record["error"] = resp.get("error") or val_error or resp.get("list_environment_info") or f"http={http_status} val={val_status}"

    return record


def append_result(record: dict):
    line = json.dumps(record, ensure_ascii=False)
    with WRITE_LOCK:
        with RESULTS_PATH.open("a", encoding="utf-8") as f:
            f.write(line + "\n")


def run_batch(label: str, tasks: list[tuple[str, dict, int]], max_workers: int, force: bool):
    existing = load_existing_results()
    seen = {(r["mode"], r["method"], r["n"]) for r in existing}
    pending = tasks if force else [t for t in tasks if (t[0], t[1]["method"], t[2]) not in seen]
    print(f"[{label}] total={len(tasks)}, skipped={len(tasks)-len(pending)}, running={len(pending)} (workers={max_workers})", flush=True)
    if not pending:
        return []

    t_start = time.monotonic()
    completed = []
    counts = {}
    with ThreadPoolExecutor(max_workers=max_workers) as pool:
        futures = {pool.submit(run_single, mode, item, n): (mode, item["method"], n) for mode, item, n in pending}
        for idx, fut in enumerate(as_completed(futures), 1):
            rec = fut.result()
            append_result(rec)
            completed.append(rec)
            v = rec["verdict"]
            counts[v] = counts.get(v, 0) + 1
            if idx % 10 == 0 or idx == len(pending) or len(pending) <= 20:
                elapsed = time.monotonic() - t_start
                rate = idx / elapsed if elapsed > 0 else 0
                eta_s = int((len(pending) - idx) / rate) if rate > 0 else 0
                with PRINT_LOCK:
                    print(
                        f"[{label}] {idx}/{len(pending)} | {rec['mode']} {rec['method']} N={rec['n']} -> {v} ({rec['elapsed_ms']}ms, core={rec['core_passed']}/{rec['core_total']}, edge={rec['edge_passed']}/{rec['edge_total']}) | counts={counts} | ETA={eta_s}s",
                        flush=True,
                    )
    return completed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true")
    parser.add_argument("--passthrough", action="store_true")
    parser.add_argument("--std", action="store_true")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    if not any([args.smoke, args.passthrough, args.std, args.all]):
        parser.error("Specify one of --smoke, --passthrough, --std, --all")

    ensure_passthrough_runner()
    manifest = load_manifest()

    if args.force and RESULTS_PATH.exists():
        RESULTS_PATH.unlink()

    if args.smoke:
        tasks = [("passthrough", manifest[m], 3) for m in SMOKE_METHODS]
        run_batch("SMOKE", tasks, max_workers=args.workers, force=True)

    if args.passthrough or args.all:
        tasks = [("passthrough", manifest[m], n) for n in (2, 3, 4) for m in manifest]
        run_batch("PASSTHROUGH", tasks, max_workers=args.workers, force=args.force)

    if args.std or args.all:
        tasks = [("std", manifest[m], n) for n in (2, 3, 4) for m in manifest]
        run_batch("STD", tasks, max_workers=args.workers, force=args.force)


if __name__ == "__main__":
    main()
