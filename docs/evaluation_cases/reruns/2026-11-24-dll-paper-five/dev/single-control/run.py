# Development control (decided after seeing part of the main results): reruns the singly linked
# demo sweep (../../../2026-11-18-recursion-check/paper-five/demo-sweep/run.py, library `nth`) with the
# same binary and runtime as the main run, so that the singly / doubly linked comparison does not mix
# in adapter changes made since 2026-11-18. Requests and scoring are those of the original run.py;
# only the output location and the pinning differ. The default runner is used: the working tree's
# library is already the `nth` set (nthNextRef as the only traversal component).
# Usage (this directory): VALUES=default|alt BIN=<run_payload copy> python3 run.py
import hashlib, itertools, json, os, pathlib, re, subprocess, sys, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[5]
sweep = root / 'docs/evaluation_cases/reruns/2026-11-18-recursion-check/paper-five/demo-sweep'
five = sweep.parent
VALUE_SET = os.environ.get('VALUES', 'default')
BIN = os.environ['BIN']
VALS = [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3] if VALUE_SET == 'default' else [101, 213, 307, 419, 523, 631, 743, 857, 911, 1019, 1123, 1237]

# ---- copied unchanged from demo-sweep/run.py ----
def case(label, length, args, shift):
    ids = [f'{label}-node{i}' for i in range(length)]
    vals = [VALS[(i + shift) % len(VALS)] for i in range(length)]
    objects = [{'id': x, 'className': 'Node', 'fields': {'next': {'ref': ids[i + 1]} if i + 1 < length else None, 'val': vals[i]}} for i, x in enumerate(ids)]
    return ids, {'callLabel': label, 'contextSensitiveID': 'generated', 'objects': objects, 'values': {f'{x}-val': v for x, v in zip(ids, vals)}, 'arguments': args}

def ops(method, ids, args, t):
    if method == 'setAt':
        a, b = args
        return [{'editType': 'addNode', 'id': t + 'a', 'label': str(b), 'isLiteral': True, 'type': 'number'},
                {'editType': 'editEdgeReference', 'from': ids[a], 'oldTo': ids[a] + '-val', 'newTo': t + 'a', 'label': 'val'}]
    if method == 'insert':
        i, x = args
        made = [{'editType': 'addNode', 'id': t + 'n', 'label': 'Node', 'isLiteral': False},
                {'editType': 'addNode', 'id': t + 'v', 'label': str(x), 'isLiteral': True, 'type': 'number'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': t + 'v', 'label': 'val'}]
        if i + 1 < len(ids):
            return made + [{'editType': 'addEdge', 'from': t + 'n', 'to': ids[i + 1], 'label': 'next'},
                           {'editType': 'editEdgeReference', 'from': ids[i], 'oldTo': ids[i + 1], 'newTo': t + 'n', 'label': 'next'}]
        return made + [{'editType': 'addEdge', 'from': ids[i], 'to': t + 'n', 'label': 'next'}]
    if method == 'prepend':
        return [{'editType': 'addNode', 'id': t + 'n', 'label': 'Node', 'isLiteral': False},
                {'editType': 'addNode', 'id': t + 'v', 'label': str(args[0]), 'isLiteral': True, 'type': 'number'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': t + 'v', 'label': 'val'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': ids[0], 'label': 'next'},
                {'editType': 'addVariable', 'to': t + 'n', 'label': 'return'}]
    if method == 'append':
        return [{'editType': 'addNode', 'id': t + 'n', 'label': 'Node', 'isLiteral': False},
                {'editType': 'addNode', 'id': t + 'v', 'label': str(args[0]), 'isLiteral': True, 'type': 'number'},
                {'editType': 'addEdge', 'from': t + 'n', 'to': t + 'v', 'label': 'val'},
                {'editType': 'addEdge', 'from': ids[-1], 'to': t + 'n', 'label': 'next'}]
    return [{'editType': 'deleteEdge', 'from': ids[-2], 'to': ids[-1], 'label': 'next'}]

INDEXED = ('setAt', 'insert')

def demo(method, item, n):
    if method in INDEXED:
        return 6, [item, 50 + 7 * n]
    return item, ([50 + 7 * n] if method in ('append', 'prepend') else [])

def request(method, lengths):
    base = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())
    first = base['method_calls'][0]
    calls, cases = [], []
    for n, item in enumerate(lengths):
        label = f'demo{n + 1}'
        length, args = demo(method, item, n)
        ids, c = case(label, length, args, 3 * n)
        call = dict(first)
        call.update(callLabel=label, contextSensitiveID='generated', receiverObject=ids[0], arguments=args, operations=ops(method, ids, args, f'__{label}'),
                    precondGraph={'nodes': [], 'edges': []}, actualGraph={'nodes': [], 'edges': []}, idMapping={})
        calls.append(call); cases.append(c)
    return {**base, 'method_calls': calls, 'validation': {**base['validation'], 'cases': cases}}
# ---- end of the copy ----

env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_', 'REFSYN_'))}

def compare(method, response):
    call = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())['method_calls'][0]
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(five / 'counterexamples/heldout.mjs'), 'className': call['receiverClassName'], 'method': call['methodName'],
        'helpers': response['code'], 'composedMethod': response['composed_method_code']}), capture_output=True, text=True, timeout=900, env={**env, 'REFERENCE': method})
    r = json.loads(c.stdout)
    return f"{r['cases'] - len(r['mismatches'])}/{r['cases']}"

def digest():
    files = [root / 'runtime/refsyn-escher-adapter.mjs', root / 'scripts/run_escher.js', root / 'scripts/compare_with_reference.mjs', pathlib.Path(BIN)]
    files += sorted(f for f in (root / 'external/escher-ts/dist').rglob('*') if f.is_file())
    return hashlib.sha256(b''.join(hashlib.sha256(f.read_bytes()).digest() for f in files)).hexdigest()

pools = {'append': [1, 2, 3, 4, 5, 6], 'popBack': [2, 3, 4, 5, 6], 'prepend': [1, 2, 3, 4, 5, 6], 'setAt': [0, 1, 2, 3, 4, 5], 'insert': [0, 1, 2, 3, 4]}
KEY_HOLES = {'append': ['append_h1'], 'popBack': ['popBack_h0'], 'setAt': ['setAt_h0'], 'insert': ['insert_h1', 'insert_h2'], 'prepend': ['prepend_h1']}
start = digest()
reqdir = here / f'requests-{VALUE_SET}'; reqdir.mkdir(exist_ok=True)
rows = []
for method, pool in pools.items():
    for size in [1, 2, 3]:
        for lengths in itertools.combinations(pool, size):
            if digest() != start:
                sys.exit('runtime files changed during the run; stopping')
            path = reqdir / f"{method}-{'-'.join(map(str, lengths))}.json"
            path.write_text(json.dumps(request(method, lengths)))
            t0 = time.monotonic()
            p = subprocess.run([BIN, str(path)], capture_output=True, text=True, env=env, timeout=900, cwd=root)
            row = {'values': VALUE_SET, 'library': 'nth (working tree)', 'method': method, 'lengths': list(lengths), 'seconds': round(time.monotonic() - t0, 2)}
            m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
            if not m:
                row['error'] = (p.stdout + p.stderr)[-300:]
            else:
                resp = json.loads(m[2]); v = resp.get('validation') or {}
                row['validation'] = v.get('status') or resp.get('error')
                row['terms'] = {e['name']: e.get('rendered') or e.get('error') for e in resp.get('escher_results') or []}
                holes = [e for e in resp.get('escher_results') or [] if e['name'] in KEY_HOLES[method]]
                row['recursive'] = any(e.get('rendered') and f"{e['name']}(" in e['rendered'].split('=', 1)[-1] for e in holes)
                if v.get('status') == 'passed':
                    row['heldout'] = compare(method, resp)
            rows.append(row)
            print(json.dumps({k: v for k, v in row.items() if k != 'terms'}), flush=True)
            (here / f'results-{VALUE_SET}.json').write_text(json.dumps({'pinned': start, 'rows': rows}, indent=1))
