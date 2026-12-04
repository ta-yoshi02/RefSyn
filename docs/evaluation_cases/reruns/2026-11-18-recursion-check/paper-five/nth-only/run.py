# Mixed condition (decided after seeing the full/base results): the base library plus nthNextRef.
# Runs the five recordings, and the four recordings with the counterexample demonstrations of
# ../counterexamples, with both adapters; scores on ../counterexamples/heldout.mjs and the recorded
# 15 reference inputs.
import json, os, pathlib, re, subprocess, time
here = pathlib.Path(__file__).resolve().parent
five = here.parent
root = here.parents[5]
methods = ['setAt', 'insert', 'append', 'prepend', 'popBack']

def compare(method, response, reference):
    call = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())['method_calls'][0]
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(reference), 'className': call['receiverClassName'], 'method': call['methodName'],
        'helpers': response['code'], 'composedMethod': response['composed_method_code']}),
        capture_output=True, text=True, timeout=600, env={**os.environ, 'REFERENCE': method})
    r = json.loads(c.stdout)
    return {'score': f"{r['cases'] - len(r['mismatches'])}/{r['cases']}", 'mismatches': [m['case'] for m in r['mismatches']]}

rows = []
for demos in ['recorded', 'added']:
    for adapter in ['old', 'new']:
        for method in methods:
            request = root / 'tests/recordings' / method / 'request.json'
            if demos == 'added':
                request = five / 'counterexamples' / f'{method}-request.json'
                if not request.exists():
                    continue
            out = here / 'runs' / f'{demos}-{adapter}' / method
            out.mkdir(parents=True, exist_ok=True)
            env = {**os.environ, 'ESCHER_JS_RUNNER': str(five / 'runner.mjs'), 'REFSYN_LIB': 'nth', 'REFSYN_ADAPTER': adapter, 'REFSYN_LOG': str(out / 'components.jsonl')}
            (out / 'components.jsonl').unlink(missing_ok=True)
            start = time.monotonic()
            p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(request)], capture_output=True, text=True, env=env, timeout=600)
            row = {'demos': demos, 'adapter': adapter, 'method': method, 'seconds': round(time.monotonic() - start, 2)}
            (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
            response = json.loads(re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)[2])
            (out / 'response.json').write_text(json.dumps(response, indent=1))
            v = response.get('validation') or {}
            row.update(demonstrations=v.get('checked_demonstrations'), validation=v.get('status'), validation_error=v.get('error'),
                       holes=[{'name': e['name'], 'success': e['success'], 'term': (e.get('rendered') or '').split('=', 1)[-1].strip() or e.get('error')} for e in response.get('escher_results') or []])
            if v.get('status') == 'passed':
                row['heldout'] = compare(method, response, five / 'counterexamples' / 'heldout.mjs')
                row['recorded15'] = compare(method, response, root / 'tests/recordings' / method / 'reference.mjs')['score']
            rows.append(row)
            print(json.dumps({k: v for k, v in row.items() if k not in ('holes', 'heldout')} | {'heldout': row.get('heldout', {}).get('score')}), flush=True)
(here / 'results.json').write_text(json.dumps(rows, indent=1))
