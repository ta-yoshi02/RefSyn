# Which demonstrations are enough? For the methods in METHODS (default append, popBack), builds requests from generated
# demonstrations only (no Kanon recording): every set of 1 to 3 distinct list lengths, one
# demonstration per length, in ascending order, each on its own fresh list. Synthesizes with the C1
# adapter under two libraries and scores on ../counterexamples/heldout.mjs.
# Usage (repository root): cargo build --example run_payload && python3 <this file>
import itertools, json, os, pathlib, re, subprocess, sys, time
here = pathlib.Path(__file__).resolve().parent
five = here.parent
root = here.parents[5]
sys.path.insert(0, str(five / 'counterexamples'))
# VALUES=alt: distinct positive values without zero, to see whether results depend on value coincidences.
VALUE_SET = os.environ.get('VALUES', 'default')
VALS = [14, -8, 23, 0, 31, -5, 17, 42, 9, -12, 26, 3] if VALUE_SET == 'default' else [101, 213, 307, 419, 523, 631, 743, 857, 911, 1019, 1123, 1237]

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

# A sweep item is a list length (append, popBack, prepend) or an index on a list of fixed length 6
# (setAt, insert): with the length fixed, an index cannot be read off the list's end instead.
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

def compare(method, response):
    call = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())['method_calls'][0]
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(five / 'counterexamples/heldout.mjs'), 'className': call['receiverClassName'], 'method': call['methodName'],
        'helpers': response['code'], 'composedMethod': response['composed_method_code']}), capture_output=True, text=True, timeout=600, env={**os.environ, 'REFERENCE': method})
    r = json.loads(c.stdout)
    return f"{r['cases'] - len(r['mismatches'])}/{r['cases']}"

all_pools = {'append': [1, 2, 3, 4, 5, 6], 'popBack': [2, 3, 4, 5, 6], 'prepend': [1, 2, 3, 4, 5, 6], 'setAt': [0, 1, 2, 3, 4, 5], 'insert': [0, 1, 2, 3, 4]}
# insert after the last node (index 5) writes no `next` for the new node, so its operation graph has
# another shape than the others and RefSyn cannot align it; such a demonstration is left out.
pools = {m: all_pools[m] for m in os.environ.get('METHODS', 'append,popBack').split(',')}
tag = '' if os.environ.get('METHODS', 'append,popBack') == 'append,popBack' else '-' + os.environ['METHODS'].replace(',', '-')
# The holes that locate the node to change (the others are the argument or `this`).
KEY_HOLES = {'append': ['append_h1'], 'popBack': ['popBack_h0'], 'setAt': ['setAt_h0'], 'insert': ['insert_h1', 'insert_h2'], 'prepend': ['prepend_h1']}
rows = []
reqdir = here / ('requests' if VALUE_SET == 'default' else f'requests-{VALUE_SET}'); reqdir.mkdir(exist_ok=True)
for lib in ['base', 'nth']:
    for method, pool in pools.items():
        for size in [1, 2, 3]:
            for lengths in itertools.combinations(pool, size):
                path = reqdir / f"{method}-{'-'.join(map(str, lengths))}.json"  # items: lengths, or indices for setAt and insert
                path.write_text(json.dumps(request(method, lengths)))
                env = {**os.environ, 'ESCHER_JS_RUNNER': str(five / 'runner.mjs'), 'REFSYN_LIB': lib, 'REFSYN_ADAPTER': 'new'}
                start = time.monotonic()
                p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(path)], capture_output=True, text=True, env=env, timeout=600)
                row = {'values': VALUE_SET, 'library': lib, 'method': method, 'lengths': list(lengths), 'seconds': round(time.monotonic() - start, 2)}
                m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
                if not m:
                    row['error'] = (p.stdout + p.stderr)[-300:]
                else:
                    resp = json.loads(m[2]); v = resp.get('validation') or {}
                    row['validation'] = v.get('status') or resp.get('error')
                    holes = [e for e in resp.get('escher_results') or [] if e['name'] in KEY_HOLES.get(method, [])]
                    row['terms'] = {e['name']: e.get('rendered') or e.get('error') for e in resp.get('escher_results') or []}
                    row['term'] = (holes[0].get('rendered') or holes[0].get('error')) if holes else None
                    row['recursive'] = any(e.get('rendered') and f"{e['name']}(" in e['rendered'].split('=', 1)[-1] for e in holes)
                    if v.get('status') == 'passed':
                        row['heldout'] = compare(method, resp)
                rows.append(row)
                print(json.dumps({k: v for k, v in row.items() if k not in ('term', 'terms')}), flush=True)
(here / (f'results{tag}.json' if VALUE_SET == 'default' else f'results{tag}-{VALUE_SET}.json')).write_text(json.dumps(rows, indent=1))
