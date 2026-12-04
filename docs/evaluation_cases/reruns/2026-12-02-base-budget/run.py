# Synthesizes the five paper methods with the base components only (no traversal components) under
# increasing per-measure time budgets, with the recorded demonstrations alone and with the added
# demonstrations fixed on 2026-11-18, and compares adopted methods with the reference on held-out inputs.
# Usage: REFSYN_ROOT=<checkout of eval/nth-only-recursion-measures with run_payload built> python3 run.py [method ...]
import json, os, pathlib, re, subprocess, sys, time
here = pathlib.Path(__file__).resolve().parent
root = pathlib.Path(os.environ['REFSYN_ROOT'])
methods = sys.argv[1:] or ['setAt', 'insert', 'append', 'prepend', 'popBack']
budgets_ms = [int(b) for b in os.environ.get('BUDGETS', '2000,30000,300000').split(',')]
tag = os.environ.get('TAG')  # a separate output tree for a component condition
out_file = here / (f'results-{tag}.jsonl' if tag else 'results.jsonl')

def compare(method, response, reference):
    req = json.loads((root / 'tests/recordings' / method / 'request.json').read_text())
    call = req['method_calls'][0]
    c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
        'reference': str(reference), 'className': call['receiverClassName'], 'method': call['methodName'],
        'helpers': response['code'], 'composedMethod': response['composed_method_code']}),
        capture_output=True, text=True, timeout=600, env={**os.environ, 'REFERENCE': method, 'REFSYN_ROOT': str(root)})
    r = json.loads(c.stdout)
    return {'score': f"{r['cases'] - len(r['mismatches'])}/{r['cases']}", 'mismatches': [m['case'] for m in r['mismatches']][:20]}

for method in methods:
    demo_sets = [('recorded', root / 'tests/recordings' / method / 'request.json')]
    if (here / 'requests' / f'{method}-added.json').exists():
        demo_sets.append(('added', here / 'requests' / f'{method}-added.json'))
    if (here / 'requests' / f'{method}-added2.json').exists():
        demo_sets.append(('added2', here / 'requests' / f'{method}-added2.json'))
    if os.environ.get('DEMOS'):
        demo_sets = [d for d in demo_sets if d[0] in os.environ['DEMOS'].split(',')]
    for demos, request in demo_sets:
        for budget in budgets_ms:
            out = here / (f'runs-{tag}' if tag else 'runs') / method / demos / f'{budget}ms'
            out.mkdir(parents=True, exist_ok=True)
            (out / 'components.jsonl').unlink(missing_ok=True)
            env = {**os.environ, 'ESCHER_JS_RUNNER': str(here / 'runner.mjs'), 'REFSYN_LOG': str(out / 'components.jsonl'),
                   'ESCHER_TS_TIMEOUT_MS': str(budget), 'ESCHER_JS_PROCESS_TIMEOUT_MS': str(4 * 3600 * 1000)}
            start = time.monotonic()
            p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(request)], capture_output=True, text=True, env=env, timeout=5 * 3600)
            row = {'method': method, 'demos': demos, 'budget_ms': budget, 'seconds': round(time.monotonic() - start, 2)}
            (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
            m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
            if not m:
                row['error'] = (p.stdout + p.stderr)[-400:]
            else:
                response = json.loads(m[2])
                (out / 'response.json').write_text(json.dumps(response, indent=1))
                v = response.get('validation') or {}
                row.update(demonstrations=v.get('checked_demonstrations'), validation=v.get('status'), validation_error=v.get('error'),
                           holes=[{'name': e['name'], 'success': e['success'], 'term': (e.get('rendered') or '').split('=', 1)[-1].strip() or None,
                                   'error': e.get('error')} for e in response.get('escher_results') or []])
                if v.get('status') == 'passed':
                    row['heldout'] = compare(method, response, here / 'heldout.mjs')
            with out_file.open('a') as f:
                f.write(json.dumps(row) + '\n')
            print(json.dumps({k: v for k, v in row.items() if k not in ('holes',)} | {'holes_ok': [h['success'] for h in row.get('holes', [])]}), flush=True)
