# Tabulates results-sweep-<values>.json (集計だけ): per method and value set, the stages, the item sets
# whose method agreed with the reference on every held-out input, and the minimal ones (by inclusion).
# Usage (this directory): python3 analyze.py > sweep-table.md
import collections, json, pathlib
here = pathlib.Path(__file__).resolve().parent
METHODS = ['popFront', 'removeAfter', 'concat', 'swapAfter']
fmt = lambda s: '{' + ','.join(map(str, s)) + '}'
summary = {}
for values in ['default', 'alt']:
    rows = json.loads((here / f'results-sweep-{values}.json').read_text())['rows']
    for m in METHODS:
        rs = [r for r in rows if r['method'] == m]
        ok = [tuple(r['items']) for r in rs if r.get('heldout') and r['heldout'].split('/')[0] == r['heldout'].split('/')[1]]
        minimal = [s for s in ok if not any(set(t) < set(s) for t in ok)]
        stages = collections.Counter('correct' if tuple(r['items']) in ok else ('overfit' if r['stage'] == 'passed' else r['stage']) for r in rs)
        summary[f'{values}/{m}'] = {'combinations': len(rs), 'correct': len(ok), 'stages': dict(stages),
                                    'correct_sets': [list(s) for s in ok], 'minimal': [list(s) for s in minimal],
                                    'failing_sets': [{'items': r['items'], 'stage': r['stage'], 'heldout': r.get('heldout')} for r in rs if tuple(r['items']) not in ok],
                                    'max_seconds': max(r['seconds'] for r in rs), 'median_seconds': sorted(r['seconds'] for r in rs)[len(rs) // 2]}
(here / 'sweep-summary.json').write_text(json.dumps(summary, indent=1, ensure_ascii=False))
print('| メソッド | 値 | 正しくなった組合せ | 最小の組合せ | 失敗の段階 | 時間（中央値・最大） |')
print('| --- | --- | --- | --- | --- | --- |')
for m in METHODS:
    for values in ['default', 'alt']:
        s = summary[f'{values}/{m}']
        fails = ', '.join(f'{k} {v}' for k, v in s['stages'].items() if k != 'correct') or '—'
        print(f"| {m} | {values} | {s['correct']}/{s['combinations']} | {'、'.join(fmt(x) for x in s['minimal']) or 'なし'} | {fails} | {s['median_seconds']} s・{s['max_seconds']} s |")
