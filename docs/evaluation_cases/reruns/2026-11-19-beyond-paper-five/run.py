# Synthesizes every program of programs.mjs with the working tree's RefSyn (default runner, the
# library in src/escher_bridge.rs, the C1 adapter) and compares the adopted method on held-out inputs.
# Usage (repository root): cargo build --example run_payload && node <dir>/gen.mjs && python3 <dir>/run.py
import json, os, pathlib, re, subprocess, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[3]
# DEV_RUNNER / REFSYN_DROP / REQUESTS / OUT select development probes; unset, this is the preregistered run.
env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_JS_RUNNER', 'REFSYN_'))}
if os.environ.get('DEV_RUNNER'):
    env.update(ESCHER_JS_RUNNER=os.environ['DEV_RUNNER'], REFSYN_DROP=os.environ.get('REFSYN_DROP', ''))
requests_dir = here / os.environ.get('REQUESTS', 'requests')
out_name = os.environ.get('OUT', '')
only = set(filter(None, os.environ.get('ONLY', '').split(',')))
names = json.loads(subprocess.run(['node', '--input-type=module', '-e', "import { programs, structureOf } from './programs.mjs'; console.log(JSON.stringify(programs.map((p) => [p.name, structureOf(p).className])))"], cwd=here, capture_output=True, text=True).stdout)
rows = []
for name, class_name in names:
    if only and name not in only:
        continue
    out = here / (f'dev/{out_name}/runs' if out_name else 'runs') / name
    out.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(requests_dir / f'{name}.json')], capture_output=True, text=True, env=env, timeout=600)
    row = {'program': name, 'seconds': round(time.monotonic() - start, 2)}
    (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
    m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
    resp = json.loads(m[2])
    (out / 'response.json').write_text(json.dumps(resp, indent=1))
    v = resp.get('validation') or {}
    row.update(validation=v.get('status'), validation_error=v.get('error'), info=resp.get('list_environment_info') if not resp.get('escher_results') else None,
               holes=[{'name': e['name'], 'success': e['success'], 'term': e.get('rendered') or e.get('error')} for e in resp.get('escher_results') or []])
    if v.get('status') == 'passed':
        c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
            'reference': str(here / 'refs' / f'{name}.mjs'), 'className': class_name, 'method': name,
            'helpers': resp['code'], 'composedMethod': resp['composed_method_code']}), capture_output=True, text=True, timeout=600, env=env)
        r = json.loads(c.stdout)
        row['heldout'] = f"{r['cases'] - len(r['mismatches'])}/{r['cases']}"
        row['mismatches'] = [x['case'] for x in r['mismatches']]
    rows.append(row)
    print(json.dumps({k: v for k, v in row.items() if k not in ('holes', 'mismatches')}), flush=True)
(here / (f'dev/{out_name}/results.json' if out_name else 'results.json')).write_text(json.dumps(rows, indent=1))
