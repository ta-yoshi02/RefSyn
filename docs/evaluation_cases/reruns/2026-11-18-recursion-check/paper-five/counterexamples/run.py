# Synthesizes the four methods from the recordings plus the added demonstrations, without the four
# traversal components, and compares the adopted methods with the reference on held-out inputs.
# The runs without added demonstrations (../runs/) are scored on the same held-out inputs.
import json, os, pathlib, re, subprocess, time
here = pathlib.Path(__file__).resolve().parent
five = here.parent
root = here.parents[5]
methods = ['setAt', 'insert', 'append', 'popBack']

def compare(method, response, reference, env_extra=None):
    req = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())
    call = req['method_calls'][0]
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(reference), 'className': call['receiverClassName'], 'method': call['methodName'],
        'helpers': response['code'], 'composedMethod': response['composed_method_code']}),
        capture_output=True, text=True, timeout=600, env={**os.environ, 'REFERENCE': method})
    r = json.loads(c.stdout)
    return {'score': f"{r['cases'] - len(r['mismatches'])}/{r['cases']}", 'mismatches': [m['case'] for m in r['mismatches']]}

rows = []
for method in methods:
    for label, request, adapter in [('recorded', None, 'new'), ('added', here / f'{method}-request.json', 'old'), ('added', here / f'{method}-request.json', 'new')]:
        row = {'method': method, 'demos': label, 'adapter': adapter}
        if request is None:
            response = json.loads((five / 'runs' / f'base-{adapter}' / method / 'response.json').read_text())
        else:
            out = here / 'runs' / f'base-{adapter}' / method
            out.mkdir(parents=True, exist_ok=True)
            env = {**os.environ, 'ESCHER_JS_RUNNER': str(five / 'runner.mjs'), 'REFSYN_LIB': 'base', 'REFSYN_ADAPTER': adapter, 'REFSYN_LOG': str(out / 'components.jsonl')}
            start = time.monotonic()
            p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(request)], capture_output=True, text=True, env=env, timeout=600)
            row['seconds'] = round(time.monotonic() - start, 2)
            (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
            m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
            response = json.loads(m[2])
            (out / 'response.json').write_text(json.dumps(response, indent=1))
        v = response.get('validation') or {}
        row.update(demonstrations=v.get('checked_demonstrations'), validation=v.get('status'), validation_error=v.get('error'),
                   holes=[{'name': e['name'], 'success': e['success'], 'term': (e.get('rendered') or '').split('=', 1)[-1].strip() or e.get('error')} for e in response.get('escher_results') or []])
        if v.get('status') == 'passed':
            row['heldout'] = compare(method, response, here / 'heldout.mjs')
            row['recorded15'] = compare(method, response, root / 'tests/recordings' / method / 'reference.mjs')['score']
        rows.append(row)
        print(json.dumps({k: (v if k not in ('holes',) else None) for k, v in row.items() if k != 'holes'} | {'heldout': row.get('heldout', {}).get('score')}), flush=True)
(here / 'results.json').write_text(json.dumps(rows, indent=1))
