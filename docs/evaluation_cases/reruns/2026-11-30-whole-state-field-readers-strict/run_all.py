# ../2026-11-24-whole-state-baseline-current/run_all.py の写し。変えたのは METHODS（9メソッド）と、MOLD の要求の場所
# （論文の5メソッドは tests/recordings、追加の4メソッドは ../2026-11-24-paper-four-more/requests/main）だけ。
# PREREGISTRATION.md の本実行。10ラウンド × 予算 (a)(b) × 側 {MOLD, W, WR} × 9メソッド、1試行1プロセス、順に実行。
# 使い方（このディレクトリで）：BIN=<run_payload の写し> [ROUNDS=10] caffeinate -i python3 run_all.py
# 出力：results.jsonl（1試行1行、追記）、raw/mold/<budget>-<method>-r<k>.json（穴の課題と時間）、run.log
import hashlib, json, os, pathlib, re, subprocess, sys, time
here = pathlib.Path(__file__).resolve().parent
root = here.parents[3]
BIN = os.environ['BIN']
ROUNDS = int(os.environ.get('ROUNDS', '10'))
METHODS = ['setAt', 'append', 'prepend', 'insert', 'popBack', 'popFront', 'removeAfter', 'concat', 'swapAfter']
FOUR = {'popFront', 'removeAfter', 'concat', 'swapAfter'}
def request(method):
    if method in FOUR:
        return here.parent / '2026-11-24-paper-four-more' / 'requests' / 'main' / f'{method}.json'
    return root / f'tests/recordings/{method}/request.json'
SIDES = ['MOLD', 'W', 'WR']
BUDGET_ENV = {'a': {}, 'b': {'ESCHER_TS_MAX_COST': '32', 'ESCHER_TS_TIMEOUT_MS': '15000', 'ESCHER_TS_SEARCH_SIZE_FACTOR': '3'}}

def pinned():
    files = [root / 'runtime/refsyn-escher-adapter.mjs', root / 'scripts/run_escher.js', root / 'src/escher_bridge.rs']
    files += sorted(f for f in (root / 'external/escher-ts/dist').rglob('*') if f.is_file())
    h = {str(f.relative_to(root)): hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
    h['BIN'] = hashlib.sha256(pathlib.Path(BIN).read_bytes()).hexdigest()
    return h

base_env = {k: v for k, v in os.environ.items() if not k.startswith(('ESCHER_', 'REFSYN_', 'MOLD_'))}
start = pinned()
summary = {'adapter': start['runtime/refsyn-escher-adapter.mjs'], 'escher_bridge.rs': start['src/escher_bridge.rs'], 'run_escher.js': start['scripts/run_escher.js'],
           'run_payload': start['BIN'], 'escher-ts dist': hashlib.sha256(json.dumps({k: v for k, v in sorted(start.items()) if 'escher-ts/dist' in k}).encode()).hexdigest()}
(here / 'pinned.json').write_text(json.dumps(summary, indent=1))
(here / 'raw/mold').mkdir(parents=True, exist_ok=True)
out = open(here / 'results.jsonl', 'a')

def run_mold(budget, method, rnd):
    dump = here / f'raw/mold/{budget}-{method}-r{rnd}.json'
    env = {**base_env, **BUDGET_ENV[budget], 'ESCHER_JS_RUNNER': str(here / 'mold_runner.mjs'), 'MOLD_DUMP': str(dump), 'ESCHER_JS_PROCESS_TIMEOUT_MS': '900000'}
    t0 = time.monotonic()
    p = subprocess.run([BIN, str(request(method))], capture_output=True, text=True, env=env, cwd=root, timeout=3600)
    wall = (time.monotonic() - t0) * 1000
    row = {'wall_ms': round(wall, 1)}
    m = re.search(r'HTTP (\d+)[^\n]*\n(\{.*)', p.stdout, re.S)
    if not m:
        row.update(success=False, stage='no response', error=(p.stdout + p.stderr)[-800:])
        return row
    resp = json.loads(m[2])
    holes = resp.get('escher_results') or []
    v = resp.get('validation') or {}
    timings = json.loads(dump.read_text())['timings'] if dump.exists() else []
    row.update(http=int(m[1]), validation=v.get('status'),
               holes=[{'name': t['name'], 'success': t['success'], 'ms': round(t['ms'], 3), 'term': t['rendered'], 'error': t['error']} for t in timings],
               ms=round(sum(t['ms'] for t in timings), 3))
    row['success'] = row['http'] == 200 and len(holes) > 0 and all(h.get('success') for h in holes) and v.get('status') == 'passed'
    if not row['success']:
        row['error'] = resp.get('error')
    return row

def run_whole(variant, budget, method):
    t0 = time.monotonic()
    p = subprocess.run(['node', str(here / 'run_baseline.mjs'), variant, budget, method], capture_output=True, text=True, env=base_env, cwd=root, timeout=3600)
    wall = (time.monotonic() - t0) * 1000
    if p.returncode != 0:
        return {'success': False, 'wall_ms': round(wall, 1), 'error': p.stderr[-800:]}
    r = json.loads(p.stdout)
    return {'success': r['success'], 'ms': round(r['ms'], 3), 'wall_ms': round(wall, 1),
            'problems': [{k: (round(x[k], 3) if k == 'ms' else x[k]) for k in ('problem', 'success', 'ms', 'statuses', 'cost', 'level', 'measure', 'recursive', 'term', 'error')} for x in r['rows']]}

log = open(here / 'run.log', 'a')
for rnd in range(1, ROUNDS + 1):
    order = SIDES[(rnd - 1) % 3:] + SIDES[:(rnd - 1) % 3]
    for budget in ['a', 'b']:
        for side in order:
            for method in METHODS:
                if pinned() != start:
                    sys.exit('pinned files changed; stopping')
                load = os.getloadavg()[0]
                row = run_mold(budget, method, rnd) if side == 'MOLD' else run_whole(side, budget, method)
                row = {'round': rnd, 'budget': budget, 'side': side, 'method': method, 'load1': round(load, 2), 'time': time.strftime('%H:%M:%S'), **row}
                out.write(json.dumps(row, ensure_ascii=False) + '\n'); out.flush()
                msg = f"r{rnd} {budget} {side:4} {method:8} {'OK ' if row['success'] else 'NG '} {row.get('ms', '-')} ms (wall {row['wall_ms']}) load {load:.2f}"
                print(msg, flush=True); log.write(msg + '\n'); log.flush()
if pinned() != start:
    sys.exit('pinned files changed (after the last trial)')
print('done')
