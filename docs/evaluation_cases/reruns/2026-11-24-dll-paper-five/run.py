# Sweep of PREREGISTRATION.md. For each method and every set of 1 to 3 sweep items (one demonstration
# per item, ascending, each on its own fresh list), builds the request with gen.mjs, synthesizes with
# run_payload (default runner, so the library of src/escher_bridge.rs and the C1 adapter, default
# budget), and compares the adopted method with refs/<method>.mjs.
#
# Usage (this directory): VALUES=default|alt [METHODS=a,b] [BIN=path] [DIAG=1] python3 run.py
#   BIN : the run_payload to use (a copy, so that a rebuild by another session cannot change it).
#   DIAG=1 : the preregistered boundary diagnostics instead of the sweep (results-diag-<values>.json).
# Before every synthesis the runtime files are hashed and compared with the hashes at the start; the
# run stops if any changed (other sessions share this checkout).
import hashlib, itertools, json, os, pathlib, re, subprocess, sys, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[3]
VALUES = os.environ.get('VALUES', 'default')
BIN = os.environ.get('BIN', str(root / 'target/debug/examples/run_payload'))
DIAG = os.environ.get('DIAG') == '1'
POOLS = {'dllPushBack': [1, 2, 3, 4, 5, 6], 'dllPopBack': [2, 3, 4, 5, 6], 'dllSetAt': [0, 1, 2, 3, 4, 5],
         'dllInsert': [0, 1, 2, 3, 4], 'dllPrepend': [1, 2, 3, 4, 5, 6]}
METHODS = os.environ.get('METHODS', ','.join(POOLS)).split(',')
# Boundary diagnostics (PREREGISTRATION.md): demonstrations the sweep leaves out.
DIAGNOSTICS = [('dllInsert', [5]), ('dllInsert', [2, 5]), ('dllInsert', [0, 3, 5])]

def pinned_files():
    files = [root / 'runtime/refsyn-escher-adapter.mjs', root / 'scripts/run_escher.js', root / 'src/escher_bridge.rs',
             root / 'scripts/compare_with_reference.mjs']
    files += sorted((root / 'external/escher-ts/dist').rglob('*'))
    return [f for f in files if f.is_file()]

def digest():
    h = {str(f.relative_to(root)): hashlib.sha256(f.read_bytes()).hexdigest() for f in pinned_files()}
    h['BIN:' + BIN] = hashlib.sha256(pathlib.Path(BIN).read_bytes()).hexdigest()
    return h

def summary(h):
    return {'run_payload': h['BIN:' + BIN], 'adapter': h['runtime/refsyn-escher-adapter.mjs'], 'escher_bridge.rs': h['src/escher_bridge.rs'],
            'run_escher.js': h['scripts/run_escher.js'], 'compare_with_reference.mjs': h['scripts/compare_with_reference.mjs'],
            'escher-ts dist': hashlib.sha256(json.dumps({k: v for k, v in sorted(h.items()) if 'escher-ts/dist' in k}).encode()).hexdigest(),
            'escher-ts dist files': sum(1 for k in h if 'escher-ts/dist' in k)}

def strip_prev(snapshot):
    objs = {k: {**o, 'fields': [f for f in o['fields'] if f[0] != 'prev']} for k, o in (snapshot.get('objects') or {}).items()}
    return {**snapshot, 'objects': objs}

def kind(m):
    a, e = m['actual'], m['expected']
    if 'error' in a: return 'error'
    out = a.get('outcome', {})
    if 'threw' in out: return 'threw ' + out['threw']
    if 'timedOut' in out: return 'timedOut'
    if strip_prev(a) == strip_prev(e): return 'prev only'
    return 'state'

def compare(method, resp, env):
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(here / 'refs' / f'{method}.mjs'), 'className': 'DNode', 'method': method,
        'helpers': resp['code'], 'composedMethod': resp['composed_method_code']}), capture_output=True, text=True, timeout=900, env=env)
    r = json.loads(c.stdout)
    return r['cases'], [{'case': m['case'], 'kind': kind(m)} for m in r['mismatches']]

env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_', 'REFSYN_'))}  # default runner and budget
subprocess.run(['node', 'gen.mjs', '--refs'], cwd=here, check=True)
start_hash = digest()
jobs = DIAGNOSTICS if DIAG else [(m, list(c)) for m in METHODS for size in [1, 2, 3] for c in itertools.combinations(POOLS[m], size)]
tag = f"{'diag' if DIAG else 'sweep'}-{VALUES}"
reqdir, respdir = here / 'requests' / tag, here / 'responses' / tag
reqdir.mkdir(parents=True, exist_ok=True); respdir.mkdir(parents=True, exist_ok=True)
out_path = here / f"results-{tag}{'' if METHODS == list(POOLS) or DIAG else '-' + '-'.join(METHODS)}.json"
rows = []
for method, items in jobs:
    if digest() != start_hash:
        sys.exit('runtime files changed during the run; stopping')
    stem = f"{method}-{'-'.join(map(str, items))}"
    path = reqdir / f'{stem}.json'
    subprocess.run(['node', 'gen.mjs', VALUES, method, ','.join(map(str, items)), str(path)], cwd=here, check=True)
    t0 = time.monotonic()
    p = subprocess.run([BIN, str(path)], capture_output=True, text=True, env=env, timeout=900, cwd=root)
    row = {'values': VALUES, 'method': method, 'items': items, 'seconds': round(time.monotonic() - t0, 2)}
    m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
    if not m:
        row.update(stage='no response', error=(p.stdout + p.stderr)[-600:])
    else:
        row['http'] = int(m[1])
        resp = json.loads(m[2])
        keep = {k: resp.get(k) for k in ('error', 'validation', 'escher_results', 'code', 'composed_method_code', 'list_environment_info') if k in resp}
        (respdir / f'{stem}.json').write_text(json.dumps(keep, indent=1))
        v = resp.get('validation') or {}
        holes = resp.get('escher_results') or []
        row['holes'] = [{'name': e['name'], 'success': e.get('success'), 'term': e.get('rendered'), 'error': e.get('error')} for e in holes]
        row['recursive'] = any(e.get('rendered') and f"{e['name']}(" in e['rendered'].split('=', 1)[-1] for e in holes)
        if row['http'] != 200 or (not holes and resp.get('error')):
            row.update(stage='rejected', error=resp.get('error'))
        elif any(not e.get('success') for e in holes):
            row.update(stage='search failed', error=resp.get('error'))
        elif v.get('status') != 'passed':
            row.update(stage='validation failed', validation=v.get('status'), error=v.get('error') or resp.get('error'))
        else:
            row['stage'] = 'passed'
            n, mism = compare(method, resp, env)
            row['heldout'] = f'{n - len(mism)}/{n}'
            row['mismatches'] = mism
    rows.append(row)
    print(json.dumps({k: v for k, v in row.items() if k not in ('holes', 'mismatches')}), flush=True)
    out_path.write_text(json.dumps({'pinned': summary(start_hash), 'rows': rows}, indent=1))
if digest() != start_hash:
    sys.exit('runtime files changed during the run (after the last synthesis)')
print('done', out_path)
