# Development runs, chosen after seeing the first results (README.md, "開発用"). Same driver as
# run.py, with the request or budget changed as named in each row.
import json, os, pathlib, re, subprocess, time
here = pathlib.Path(__file__).resolve().parent
exp = here.parent
root = exp.parents[3]
RUNS = [
    # label, request, reference, class, method, environment
    ('bstGet-6demos-f3', 'dev/requests/bstGet-6demos.json', 'bstGet', 'BNode', 'bstGet', {'ESCHER_TS_SEARCH_SIZE_FACTOR': '3'}),
    ('bstGet-6demos-f1', 'dev/requests/bstGet-6demos.json', 'bstGet', 'BNode', 'bstGet', {'ESCHER_TS_SEARCH_SIZE_FACTOR': '1'}),
    ('bstGet-cost40-30s-f3', 'requests/bstGet.json', 'bstGet', 'BNode', 'bstGet', {'ESCHER_TS_SEARCH_SIZE_FACTOR': '3', 'ESCHER_TS_MAX_COST': '40', 'ESCHER_TS_TIMEOUT_MS': '30000'}),
    ('bstGet-cost40-30s-f1', 'requests/bstGet.json', 'bstGet', 'BNode', 'bstGet', {'ESCHER_TS_SEARCH_SIZE_FACTOR': '1', 'ESCHER_TS_MAX_COST': '40', 'ESCHER_TS_TIMEOUT_MS': '30000'}),
    ('remove-15s-f1', 'requests/remove.json', 'remove', 'Node', 'remove', {'ESCHER_TS_SEARCH_SIZE_FACTOR': '1', 'ESCHER_TS_TIMEOUT_MS': '15000'}),
]
only = set(filter(None, os.environ.get('ONLY', '').split(',')))
rows = []
for label, request, ref, class_name, method, extra in RUNS:
    if only and label not in only:
        continue
    out = here / 'runs' / label
    out.mkdir(parents=True, exist_ok=True)
    times = out / 'hole_times.jsonl'
    times.unlink(missing_ok=True)
    env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_', 'REFSYN_'))}
    env.update(ESCHER_JS_RUNNER=str(exp / 'runner.mjs'), HOLE_TIMES=str(times), **extra)
    start = time.monotonic()
    p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(exp / request)], capture_output=True, text=True, env=env, timeout=1800)
    row = {'run': label, 'env': extra, 'seconds': round(time.monotonic() - start, 2)}
    (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
    m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
    resp = json.loads(m[2]) if m else {}
    (out / 'response.json').write_text(json.dumps(resp, indent=1))
    v = resp.get('validation') or {}
    hole_ms = {json.loads(l)['name']: json.loads(l)['ms'] for l in times.read_text().splitlines()} if times.exists() else {}
    row.update(validation=v.get('status'), holes=[{'name': e['name'], 'success': e['success'], 'ms': hole_ms.get(e['name']),
        'term': (e.get('rendered') or '').split('=\n', 1)[-1].strip() or None, 'error': e.get('error')} for e in resp.get('escher_results') or []])
    if v.get('status') == 'passed':
        c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
            'reference': str(exp / 'refs' / f'{ref}.mjs'), 'className': class_name, 'method': method,
            'helpers': resp['code'], 'composedMethod': resp['composed_method_code']}), capture_output=True, text=True, timeout=600)
        r = json.loads(c.stdout)
        row['heldout'] = f"{r['cases'] - len(r['mismatches'])}/{r['cases']}"
    rows.append(row)
    print(json.dumps({k: row[k] for k in ('run', 'seconds', 'validation', 'heldout') if k in row}), flush=True)
(here / 'results.json').write_text(json.dumps(rows, indent=1))
