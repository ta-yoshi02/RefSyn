# Runs every case of the experiment under one search-size factor and compares adopted methods with
# the references on held-out inputs. Usage (repository root built: cargo build --example run_payload):
#   FACTOR=3 python3 run.py      # or FACTOR=1; ONLY=a,b to select; SET=boundary for boundary requests
import json, os, pathlib, re, subprocess, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[3]
factor = os.environ['FACTOR']
only = set(filter(None, os.environ.get('ONLY', '').split(',')))
cases = json.loads(subprocess.run(['node', '--input-type=module', '-e',
    "import { programs } from './programs.mjs'; import { recorded } from './recorded.mjs';"
    "console.log(JSON.stringify([...recorded.map((r) => [r.name, r.request, r.className, r.method]), ...programs.map((p) => ['gen-' + p.name, 'requests/' + p.name + '.json', p.className, p.name])]))"],
    cwd=here, capture_output=True, text=True, check=True).stdout)
rows = []
for name, request, class_name, method in cases:
    if only and name not in only:
        continue
    out = here / 'runs' / f'factor{factor}' / name
    out.mkdir(parents=True, exist_ok=True)
    times = out / 'hole_times.jsonl'
    times.unlink(missing_ok=True)
    env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_', 'REFSYN_'))}
    env.update(ESCHER_JS_RUNNER=str(here / 'runner.mjs'), ESCHER_TS_SEARCH_SIZE_FACTOR=factor, HOLE_TIMES=str(times))
    start = time.monotonic()
    p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str((here / request).resolve())], capture_output=True, text=True, env=env, timeout=900)
    row = {'case': name, 'factor': int(factor), 'seconds': round(time.monotonic() - start, 2)}
    (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
    m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
    row['http'] = int(m[1]) if m else None
    resp = json.loads(m[2]) if m else {}
    (out / 'response.json').write_text(json.dumps(resp, indent=1))
    v = resp.get('validation') or {}
    hole_ms = {}
    if times.exists():
        for line in times.read_text().splitlines():
            t = json.loads(line); hole_ms[t['name']] = t['ms']
    row.update(validation=v.get('status'), error=None if resp.get('escher_results') else (resp.get('error') or resp.get('list_environment_info')),
               holes=[{'name': e['name'], 'success': e['success'], 'ms': hole_ms.get(e['name']),
                       'term': (e.get('rendered') or '').split('=\n', 1)[-1].strip() or None, 'error': e.get('error')} for e in resp.get('escher_results') or []])
    if v.get('status') == 'passed':
        c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
            'reference': str(here / 'refs' / f"{name.removeprefix('gen-')}.mjs"), 'className': class_name, 'method': method,
            'helpers': resp['code'], 'composedMethod': resp['composed_method_code']}), capture_output=True, text=True, timeout=600)
        r = json.loads(c.stdout)
        row['heldout'] = f"{r['cases'] - len(r['mismatches'])}/{r['cases']}"
        row['mismatches'] = [x['case'] for x in r['mismatches']]
        (out / 'composed.js').write_text('\n'.join(resp['code']) + '\n' + resp['composed_method_code'])
    rows.append(row)
    print(json.dumps({k: row[k] for k in ('case', 'factor', 'seconds', 'http', 'validation', 'heldout') if k in row}), flush=True)
(here / 'runs' / f'factor{factor}' / ('results.json' if not only else 'results-partial.json')).write_text(json.dumps(rows, indent=1))
