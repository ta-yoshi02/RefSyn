# Copied from ../2026-11-24-paper-four-more/run.py for swapAdjacent (2026-11-25). Changes: MODE=main
# runs every variant of programs.mjs MAIN_VARIANTS; MODE=sweep takes ORDER=ab|alt; MODE=old runs the
# request files given in FILES (comma separated, the 2026-09-09 payload and its conversion) without
# the held-out comparison (their class is Obj with fields f/g). Pinning and stages are unchanged.
# Experiments A (main result) and B (sweep) of PREREGISTRATION.md. Builds each request with gen.mjs,
# synthesizes with run_payload (default runner, so the library of src/escher_bridge.rs and the C1
# adapter, default budget; ESCHER_*/REFSYN_* removed from the environment) and compares the adopted
# method with refs/<method>.mjs (inputs satisfying the precondition) and, separately,
# refs/<method>-excluded.mjs (inputs violating it). Adapted from ../2026-11-24-dll-paper-five/run.py.
#
# Usage (this directory): BIN=<run_payload copy> MODE=main|sweep|old [VALUES=default|alt] [ORDER=ab|alt] [FILES=a.json,b.json] python3 run.py
# Before every synthesis the runtime files are hashed and compared with the hashes at the start; the
# run stops if any changed (other sessions share this checkout).
import hashlib, itertools, json, os, pathlib, re, subprocess, sys, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[3]
MODE = os.environ.get('MODE', 'main')
VALUES = os.environ.get('VALUES', 'default')
BIN = os.environ['BIN']
ORDER = os.environ.get('ORDER', 'ab')
METHODS = os.environ.get('METHODS', 'swapAdjacent').split(',')
POOLS = json.loads(subprocess.run(['node', '--input-type=module', '-e',
    "import { methods } from './programs.mjs'; console.log(JSON.stringify(Object.fromEntries(Object.entries(methods).map(([k, m]) => [k, { pool: m.sweep.pool, diag: m.diagnostics ?? [] }]))))"],
    cwd=here, capture_output=True, text=True, check=True).stdout)
VARIANTS = json.loads(subprocess.run(['node', '--input-type=module', '-e',
    "import { MAIN_VARIANTS } from './programs.mjs'; console.log(JSON.stringify(MAIN_VARIANTS.map((v) => v.id)))"],
    cwd=here, capture_output=True, text=True, check=True).stdout)

def pinned_files():
    files = [root / 'runtime/refsyn-escher-adapter.mjs', root / 'scripts/run_escher.js', root / 'src/escher_bridge.rs',
             root / 'scripts/compare_with_reference.mjs', root / 'runtime/whole-method-validation.mjs']
    files += sorted((root / 'external/escher-ts/dist').rglob('*'))
    return [f for f in files if f.is_file()]

def digest():
    h = {str(f.relative_to(root)): hashlib.sha256(f.read_bytes()).hexdigest() for f in pinned_files()}
    h['BIN'] = hashlib.sha256(pathlib.Path(BIN).read_bytes()).hexdigest()
    return h

def summary(h):
    return {'run_payload': h['BIN'], 'adapter': h['runtime/refsyn-escher-adapter.mjs'], 'escher_bridge.rs': h['src/escher_bridge.rs'],
            'run_escher.js': h['scripts/run_escher.js'], 'compare_with_reference.mjs': h['scripts/compare_with_reference.mjs'],
            'whole-method-validation.mjs': h['runtime/whole-method-validation.mjs'],
            'escher-ts dist': hashlib.sha256(json.dumps({k: v for k, v in sorted(h.items()) if 'escher-ts/dist' in k}).encode()).hexdigest(),
            'escher-ts dist files': sum(1 for k in h if 'escher-ts/dist' in k)}

def kind(m):
    a = m['actual']
    if 'error' in a: return 'error'
    out = a.get('outcome', {})
    if 'threw' in out: return 'threw ' + out['threw']
    if 'timedOut' in out: return 'timedOut'
    return 'state'

def compare(method, resp, env, suffix=''):
    # MODE=old: the 2026-09-09 payload's class Obj (val -> f, next -> g), method swapAd (old-payload/refs/).
    ref = here / 'old-payload' / 'refs' / f'swapAd{suffix}.mjs' if MODE == 'old' else here / 'refs' / f'{method}{suffix}.mjs'
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(ref), 'className': 'Obj' if MODE == 'old' else 'Node', 'method': 'swapAd' if MODE == 'old' else method,
        'helpers': resp['code'], 'composedMethod': resp['composed_method_code']}), capture_output=True, text=True, timeout=900, env=env)
    r = json.loads(c.stdout)
    return r['cases'], [{'case': m['case'], 'kind': kind(m)} for m in r['mismatches']]

env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_', 'REFSYN_'))}  # default runner and budget
subprocess.run(['node', 'gen.mjs', '--refs'], cwd=here, check=True)
start_hash = digest()
if MODE == 'main':
    jobs = [(m, v) for m in METHODS for v in VARIANTS]
    tag = 'main'
elif MODE == 'old':
    jobs = [('old', f) for f in os.environ['FILES'].split(',')]
    tag = 'old'
elif MODE == 'diag':
    jobs = [(m, d) for m in METHODS for d in POOLS[m]['diag']]
    tag = f'diag-{VALUES}'
else:
    jobs = [(m, list(c)) for m in METHODS for size in [1, 2, 3] for c in itertools.combinations(POOLS[m]['pool'], size)]
    tag = f"sweep-{VALUES}{'' if ORDER == 'ab' else '-' + ORDER}"
reqdir, respdir = here / 'requests' / tag, here / 'responses' / tag
reqdir.mkdir(parents=True, exist_ok=True); respdir.mkdir(parents=True, exist_ok=True)
out_path = here / f"results-{tag}.json"
rows = []
for method, items in jobs:
    if digest() != start_hash:
        sys.exit('runtime files changed during the run; stopping')
    if MODE == 'main':
        stem = items
        path = reqdir / f'{stem}.json'
        subprocess.run(['node', 'gen.mjs', 'main', method, items, str(path)], cwd=here, check=True)
    elif MODE == 'old':
        path = (here / items).resolve()
        stem = path.stem
    else:
        stem = f"{method}-{'-'.join(map(str, items))}"
        path = reqdir / f'{stem}.json'
        subprocess.run(['node', 'gen.mjs', 'sweep', VALUES, method, ','.join(map(str, items)), str(path), ORDER], cwd=here, check=True)
    t0 = time.monotonic()
    p = subprocess.run([BIN, str(path)], capture_output=True, text=True, env=env, timeout=900, cwd=root)
    row = {'mode': MODE, 'values': VALUES if MODE == 'sweep' else MODE, 'order': ORDER if MODE == 'sweep' else None, 'method': method, 'items': items, 'seconds': round(time.monotonic() - t0, 2)}
    m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
    if not m:
        row.update(stage='no response', error=(p.stdout + p.stderr)[-600:])
    else:
        row['http'] = int(m[1])
        resp = json.loads(m[2])
        keep = {k: resp.get(k) for k in ('error', 'validation', 'escher_results', 'code', 'composed_method_code', 'list_environment_info') if k in resp}
        row['code'] = resp.get('code'); row['composed'] = resp.get('composed_method_code')
        (respdir / f'{stem}.json').write_text(json.dumps(keep, indent=1))
        v = resp.get('validation') or {}
        holes = resp.get('escher_results') or []
        row['holes'] = [{'name': e['name'], 'success': e.get('success'), 'term': e.get('rendered'), 'error': e.get('error')} for e in holes]
        row['recursive'] = any(e.get('rendered') and f"{e['name']}(" in e['rendered'].split('=', 1)[-1] for e in holes)
        if row['http'] != 200 or (not holes and (resp.get('error') or resp.get('list_environment_info'))):
            row.update(stage='rejected', error=resp.get('error') or resp.get('list_environment_info'))
        elif any(not e.get('success') for e in holes):
            row.update(stage='search failed', error=resp.get('error'))
        elif v.get('status') != 'passed':
            row.update(stage='validation failed', validation=v.get('status'), error=v.get('error') or resp.get('error'))
        else:
            row['stage'] = 'passed'
            row['validation'] = f"{v.get('checked_demonstrations')} demonstrations"
        if row['stage'] == 'passed':
            n, mism = compare(method, resp, env)
            row['heldout'] = f'{n - len(mism)}/{n}'
            row['mismatches'] = mism
            n2, mism2 = compare(method, resp, env, '-excluded')
            row['excluded'] = f'{n2 - len(mism2)}/{n2}'
            row['excluded_mismatches'] = mism2
    rows.append(row)
    print(json.dumps({k: v for k, v in row.items() if k not in ('holes', 'mismatches', 'excluded_mismatches', 'code', 'composed')}), flush=True)
    out_path.write_text(json.dumps({'pinned': summary(start_hash), 'rows': rows}, indent=1))
if digest() != start_hash:
    sys.exit('runtime files changed during the run (after the last synthesis)')
print('done', out_path)
