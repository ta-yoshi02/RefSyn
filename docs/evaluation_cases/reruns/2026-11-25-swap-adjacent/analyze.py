# Tabulates results-sweep-<values>[-alt].json (集計だけ; adapted from ../2026-11-24-paper-four-more/analyze.py):
# per value set and edit order, the stages, the item sets whose method agreed with the reference on
# every held-out input, and the minimal ones (by inclusion).
# Usage (this directory): python3 analyze.py > sweep-table.md
import collections, json, pathlib
here = pathlib.Path(__file__).resolve().parent
fmt = lambda s: '{' + ','.join(map(str, s)) + '}'
summary = {}
print('| 値 | 順 | 正しくなった組合せ | 最小の組合せ | 失敗の段階 | 時間（中央値・最大） |')
print('| --- | --- | --- | --- | --- | --- |')
for values in ['default', 'alt']:
    for order in ['ab', 'alt']:
        rs = json.loads((here / f"results-sweep-{values}{'' if order == 'ab' else '-alt'}.json").read_text())['rows']
        ok = [tuple(r['items']) for r in rs if r.get('heldout') and r['heldout'].split('/')[0] == r['heldout'].split('/')[1]]
        minimal = [s for s in ok if not any(set(t) < set(s) for t in ok)]
        stages = collections.Counter('correct' if tuple(r['items']) in ok else ('overfit' if r['stage'] == 'passed' else r['stage']) for r in rs)
        s = summary[f'{values}/{order}'] = {'combinations': len(rs), 'correct': len(ok), 'stages': dict(stages),
            'correct_sets': [list(x) for x in ok], 'minimal': [list(x) for x in minimal],
            'failing_sets': [{'items': r['items'], 'stage': r['stage'], 'heldout': r.get('heldout'), 'error': (r.get('error') or '')[:200] if isinstance(r.get('error'), str) else r.get('error')} for r in rs if tuple(r['items']) not in ok],
            'max_seconds': max(r['seconds'] for r in rs), 'median_seconds': sorted(r['seconds'] for r in rs)[len(rs) // 2]}
        fails = ', '.join(f'{k} {v}' for k, v in s['stages'].items() if k != 'correct') or '—'
        print(f"| {values} | {order} | {s['correct']}/{s['combinations']} | {'、'.join(fmt(x) for x in s['minimal']) or 'なし'} | {fails} | {s['median_seconds']} s・{s['max_seconds']} s |")
(here / 'sweep-summary.json').write_text(json.dumps(summary, indent=1, ensure_ascii=False))
