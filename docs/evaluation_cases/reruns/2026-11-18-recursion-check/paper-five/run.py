# Runs the five paper methods' Kanon recordings through run_payload under each condition, then
# compares the adopted method with the recording's reference implementation.
# Usage (repository root): cargo build --example run_payload && python3 <this file>
import json, os, pathlib, re, subprocess, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[4]
methods = ['setAt', 'insert', 'append', 'prepend', 'popBack']
conditions = [('full', 'old'), ('full', 'new'), ('base', 'old'), ('base', 'new')]
rows = []
for lib, adapter in conditions:
    for m in methods:
        rec = root / 'tests/recordings' / m
        out = here / 'runs' / f'{lib}-{adapter}' / m
        out.mkdir(parents=True, exist_ok=True)
        log = out / 'components.jsonl'
        log.unlink(missing_ok=True)
        env = {**os.environ, 'ESCHER_JS_RUNNER': str(here / 'runner.mjs'), 'REFSYN_LIB': lib, 'REFSYN_ADAPTER': adapter, 'REFSYN_LOG': str(log)}
        start = time.monotonic()
        p = subprocess.run([str(root / 'target/debug/examples/run_payload'), str(rec / 'request.json')], capture_output=True, text=True, env=env, timeout=600)
        elapsed = round(time.monotonic() - start, 2)
        (out / 'run.log').write_text(p.stdout + '\n' + p.stderr)
        mm = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
        row = {'library': lib, 'adapter': adapter, 'method': m, 'seconds': elapsed}
        if not mm:
            row['error'] = (p.stdout + p.stderr)[-300:]
            rows.append(row); print(json.dumps(row), flush=True); continue
        resp = json.loads(mm[2])
        (out / 'response.json').write_text(json.dumps(resp, indent=1))
        v = resp.get('validation') or {}
        row.update(http=int(mm[1]), validation=v.get('status'), checked=v.get('checked_demonstrations'), validation_error=v.get('error'),
                   holes=[{'name': e.get('name'), 'success': e.get('success'), 'term': (e.get('rendered') or '').split('=', 1)[-1].strip() or None, 'error': e.get('error')} for e in resp.get('escher_results') or []])
        if v.get('status') == 'passed':
            req = json.loads((rec / 'request.json').read_text())
            call = req['method_calls'][0]
            c = subprocess.run(['node', str(root / 'scripts/compare_with_reference.mjs')], input=json.dumps({
                'reference': str(rec / 'reference.mjs'), 'className': call['receiverClassName'], 'method': call['methodName'],
                'helpers': resp['code'], 'composedMethod': resp['composed_method_code']}), capture_output=True, text=True, timeout=300)
            try:
                cmp = json.loads(c.stdout)
                row['reference'] = f"{cmp['cases'] - len(cmp['mismatches'])}/{cmp['cases']}"
            except Exception:
                row['reference'] = 'error: ' + (c.stdout + c.stderr)[-200:]
        rows.append(row)
        print(json.dumps({k: v for k, v in row.items() if k != 'holes'}), flush=True)
(here / 'results.json').write_text(json.dumps(rows, indent=1))
